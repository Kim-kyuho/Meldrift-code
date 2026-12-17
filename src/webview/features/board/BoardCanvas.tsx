import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type MouseEvent,
    type ReactNode,
} from "react";
import {
    boundsOf,
    canvasRegionKinds,
    cardRectOf,
    frameRectsOf,
    regionOf,
    regionRectsOf,
    type CanvasRegionKind,
    type CardPosition,
    type CardRect,
    type ViewportState,
} from "../../../shared/canvas-layout";
import type { CodeRelation } from "../../../shared/code-objects";
import { postToHost } from "../../vscode-api";
import FrameCard from "../cards/FrameCard";
import ObjectCard from "../cards/ObjectCard";
import RegionCard from "../cards/RegionCard";
import MarkdownCard, { type MarkdownEditing } from "../markdown/MarkdownCard";
import BoardZoomControl from "../viewport/BoardZoomControl";
import { useBoardPinchZoom } from "../viewport/useBoardPinchZoom";
import { useBoardScroll } from "../viewport/useBoardScroll";
import { maxBoardZoom, minBoardZoom, useBoardZoom } from "../viewport/useBoardZoom";
import BoardRelationsLayer from "./BoardRelationsLayer";
import type { CanvasCardData, CanvasFrameData, FocusTarget, RelationDirection } from "./canvas-cards";

type BoardCanvasProps = {
    cards: CanvasCardData[];
    frames: CanvasFrameData[];
    relations: CodeRelation[];
    focusKeys: Set<string>;
    relatedKeys: Map<string, RelationDirection>;
    positions: Record<string, CardPosition>;
    initialViewport: ViewportState | null;
    selectedKey: string | null;
    dirtyKeys: Set<string>;
    focusTarget: FocusTarget | null;
    markdownEditing: MarkdownEditing | null;
    showRegions: boolean;
    toolbar: ReactNode;
    onSelect: (key: string | null) => void;
    onOpen: (key: string, alternate: boolean) => void;
    onMoveCards: (updates: Record<string, CardPosition>) => void;
    onResizeCard: (key: string, rect: CardRect) => void;
};

type DragState = {
    sourceKey: string;
    keys: string[];
    delta: CardPosition;
};

const boardMargin = 600;
const minBoardWidth = 2400;
const minBoardHeight = 1600;
const viewportSaveDelay = 500;
const editingCardKey = "editing-card";

function offsetPositions(
    positions: Record<string, CardPosition>,
    keys: string[],
    delta: CardPosition,
): Record<string, CardPosition> {
    const next = { ...positions };

    for (const key of keys) {
        const position = positions[key];
        if (position) {
            next[key] = { x: position.x + delta.x, y: position.y + delta.y };
        }
    }

    return next;
}

const regionKeyOf = (region: CanvasRegionKind) => `region:${region}`;

function isRectVisible(rect: CardRect, zoom: number, scroller: HTMLElement): boolean {
    return rect.x * zoom >= scroller.scrollLeft &&
        rect.y * zoom >= scroller.scrollTop &&
        (rect.x + rect.width) * zoom <= scroller.scrollLeft + scroller.clientWidth &&
        (rect.y + rect.height) * zoom <= scroller.scrollTop + scroller.clientHeight;
}

export default function BoardCanvas({
    cards,
    frames,
    relations,
    focusKeys,
    relatedKeys,
    positions,
    initialViewport,
    selectedKey,
    dirtyKeys,
    focusTarget,
    markdownEditing,
    showRegions,
    toolbar,
    onSelect,
    onOpen,
    onMoveCards,
    onResizeCard,
}: BoardCanvasProps) {
    const boardScrollRef = useRef<HTMLDivElement | null>(null);
    const { boardZoom, setBoardZoom } = useBoardZoom(initialViewport?.zoom);
    const { boardPanning, handleBoardPanStart, handleBoardPanMove, handleBoardPanEnd } = useBoardScroll({ boardScrollRef });
    const [dragState, setDragState] = useState<DragState | null>(null);
    const positionsRef = useRef(positions);
    const zoomRef = useRef(boardZoom);
    const viewportTimerRef = useRef<number | null>(null);

    useBoardPinchZoom({
        boardScrollRef,
        boardZoom,
        setBoardZoom,
        minZoom: minBoardZoom,
        maxZoom: maxBoardZoom,
    });

    useEffect(() => {
        positionsRef.current = positions;
        zoomRef.current = boardZoom;
    });

    const livePositions = useMemo(() => {
        if (!dragState) {
            return positions;
        }
        return offsetPositions(positions, dragState.keys, dragState.delta);
    }, [dragState, positions]);

    const cardRects = useMemo(() => {
        const rects = new Map<string, CardRect>();
        for (const card of cards) {
            const position = livePositions[card.key];
            if (position) {
                rects.set(card.key, cardRectOf(card, position));
            }
        }
        return rects;
    }, [cards, livePositions]);

    const liveFrameRects = useMemo(() => frameRectsOf(cards, livePositions), [cards, livePositions]);
    const restingFrameRects = useMemo(() => frameRectsOf(cards, positions), [cards, positions]);

    const relationRects = useMemo(() => {
        const rects = new Map(cardRects);
        for (const [key, rect] of liveFrameRects) {
            rects.set(key, rect);
        }
        return rects;
    }, [cardRects, liveFrameRects]);

    const liveRegionRects = useMemo(() => {
        return regionRectsOf(cards, livePositions, liveFrameRects);
    }, [cards, livePositions, liveFrameRects]);
    const restingRegionRects = useMemo(() => {
        return regionRectsOf(cards, positions, restingFrameRects);
    }, [cards, positions, restingFrameRects]);

    const regionCardKeys = useMemo(() => {
        const keys = new Map<CanvasRegionKind, string[]>(canvasRegionKinds.map((region) => [region, []]));
        for (const card of cards) {
            keys.get(regionOf(card.kind))?.push(card.key);
        }
        return keys;
    }, [cards]);

    const boardSize = useMemo(() => {
        const bounds = boundsOf([...relationRects.values(), ...liveRegionRects.values()]);
        return {
            width: Math.max(minBoardWidth, (bounds ? bounds.x + bounds.width : 0) + boardMargin),
            height: Math.max(minBoardHeight, (bounds ? bounds.y + bounds.height : 0) + boardMargin),
        };
    }, [relationRects, liveRegionRects]);

    const activeFrameKeys = useMemo(() => {
        const keys = new Set<string>();
        for (const card of cards) {
            if (card.frameKey && (focusKeys.has(card.key) || relatedKeys.has(card.key))) {
                keys.add(card.frameKey);
            }
        }
        return keys;
    }, [cards, focusKeys, relatedKeys]);

    const selectedFrameKey = useMemo(() => {
        return cards.find((card) => card.key === selectedKey)?.frameKey ?? null;
    }, [cards, selectedKey]);

    const saveViewport = useCallback(() => {
        if (viewportTimerRef.current !== null) {
            window.clearTimeout(viewportTimerRef.current);
        }
        viewportTimerRef.current = window.setTimeout(() => {
            viewportTimerRef.current = null;
            const scroller = boardScrollRef.current;
            if (!scroller) {
                return;
            }
            postToHost({
                type: "saveViewport",
                viewport: {
                    zoom: zoomRef.current,
                    scrollLeft: scroller.scrollLeft,
                    scrollTop: scroller.scrollTop,
                },
            });
        }, viewportSaveDelay);
    }, []);

    useLayoutEffect(() => {
        const scroller = boardScrollRef.current;
        if (scroller && initialViewport) {
            scroller.scrollLeft = initialViewport.scrollLeft;
            scroller.scrollTop = initialViewport.scrollTop;
        }
    }, []);

    useEffect(() => {
        saveViewport();
    }, [boardZoom, saveViewport]);

    useEffect(() => {
        return () => {
            if (viewportTimerRef.current !== null) {
                window.clearTimeout(viewportTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        const scroller = boardScrollRef.current;
        if (!focusTarget || !scroller) {
            return;
        }

        const rect = relationRects.get(focusTarget.key);
        if (!rect || isRectVisible(rect, boardZoom, scroller)) {
            return;
        }

        scroller.scrollTo({
            left: (rect.x + rect.width / 2) * boardZoom - scroller.clientWidth / 2,
            top: (rect.y + rect.height / 2) * boardZoom - scroller.clientHeight / 2,
            behavior: "smooth",
        });
    }, [focusTarget]);

    const finishDrag = useCallback((keys: string[], delta: CardPosition, container: CardRect | null) => {
        setDragState(null);

        const current = positionsRef.current;
        let deltaX = delta.x;
        let deltaY = delta.y;

        if (container) {
            deltaX = Math.max(deltaX, -container.x);
            deltaY = Math.max(deltaY, -container.y);
        }

        for (const key of keys) {
            const position = current[key];
            if (position) {
                deltaX = Math.max(deltaX, -position.x);
                deltaY = Math.max(deltaY, -position.y);
            }
        }

        if (deltaX === 0 && deltaY === 0) {
            return;
        }

        const moved = offsetPositions(current, keys, { x: deltaX, y: deltaY });
        const updates: Record<string, CardPosition> = {};
        for (const key of keys) {
            if (moved[key]) {
                updates[key] = moved[key];
            }
        }
        onMoveCards(updates);
    }, [onMoveCards]);

    const childKeysOf = useCallback((frameKey: string) => {
        return cards.filter((card) => card.frameKey === frameKey).map((card) => card.key);
    }, [cards]);

    const handleCardDragMove = useCallback((key: string, delta: CardPosition) => {
        setDragState({ sourceKey: key, keys: [key], delta });
    }, []);

    const handleCardDragEnd = useCallback((key: string, delta: CardPosition) => {
        finishDrag([key], delta, null);
    }, [finishDrag]);

    const handleFrameDragMove = useCallback((frameKey: string, delta: CardPosition) => {
        setDragState({ sourceKey: frameKey, keys: childKeysOf(frameKey), delta });
    }, [childKeysOf]);

    const handleFrameDragEnd = useCallback((frameKey: string, delta: CardPosition) => {
        finishDrag(childKeysOf(frameKey), delta, restingFrameRects.get(frameKey) ?? null);
    }, [childKeysOf, finishDrag, restingFrameRects]);

    const handleRegionDragMove = useCallback((region: CanvasRegionKind, delta: CardPosition) => {
        setDragState({ sourceKey: regionKeyOf(region), keys: regionCardKeys.get(region) ?? [], delta });
    }, [regionCardKeys]);

    const handleRegionDragEnd = useCallback((region: CanvasRegionKind, delta: CardPosition) => {
        finishDrag(regionCardKeys.get(region) ?? [], delta, restingRegionRects.get(region) ?? null);
    }, [regionCardKeys, finishDrag, restingRegionRects]);

    const handleBoardClick = (event: MouseEvent<HTMLDivElement>) => {
        if (event.target !== event.currentTarget || document.documentElement.dataset.boardPanning) {
            return;
        }
        onSelect(null);
    };

    const offsetOf = (key: string): CardPosition | null => {
        if (!dragState || dragState.sourceKey === key || !dragState.keys.includes(key)) {
            return null;
        }
        return dragState.delta;
    };

    const hasSelection = focusKeys.size > 0;
    // 불이 들어온 카드(선택한 카드와 그 관계 카드)는 선이 지나가지 않는다.
    const litKeys = useMemo(() => new Set([...focusKeys, ...relatedKeys.keys()]), [focusKeys, relatedKeys]);

    return (
        <div className="relative h-full w-full overflow-hidden">
            <div
                ref={boardScrollRef}
                className="board-scroll-layer h-full w-full overflow-auto"
                onPointerDown={handleBoardPanStart}
                onPointerMove={handleBoardPanMove}
                onPointerUp={handleBoardPanEnd}
                onPointerCancel={handleBoardPanEnd}
                onScroll={saveViewport}
            >
                <div
                    className="board-size-layer"
                    style={{
                        width: `${boardSize.width * boardZoom}px`,
                        height: `${boardSize.height * boardZoom}px`,
                    }}
                >
                    <div
                        className="meldrift-board relative"
                        data-low-zoom={boardZoom <= 0.5 ? "true" : undefined}
                        style={{
                            width: `${boardSize.width}px`,
                            height: `${boardSize.height}px`,
                            transform: `scale(${boardZoom})`,
                            transformOrigin: "top left",
                            cursor: boardPanning ? "grabbing" : undefined,
                        }}
                        onClick={handleBoardClick}
                    >
                        {showRegions && canvasRegionKinds.map((region) => {
                            const rect = dragState?.sourceKey === regionKeyOf(region)
                                ? restingRegionRects.get(region)
                                : liveRegionRects.get(region);
                            if (!rect) {
                                return null;
                            }

                            return (
                                <RegionCard
                                    key={region}
                                    region={region}
                                    count={regionCardKeys.get(region)?.length ?? 0}
                                    rect={rect}
                                    zoom={boardZoom}
                                    onDragMove={handleRegionDragMove}
                                    onDragEnd={handleRegionDragEnd}
                                />
                            );
                        })}
                        <BoardRelationsLayer
                            relations={relations}
                            rects={relationRects}
                            cardRects={cardRects}
                            dragging={dragState !== null}
                            highlightKeys={focusKeys}
                            blockingKeys={litKeys}
                            width={boardSize.width}
                            height={boardSize.height}
                        />
                        {frames.map((frame) => {
                            const rect = dragState?.sourceKey === frame.key
                                ? restingFrameRects.get(frame.key)
                                : liveFrameRects.get(frame.key);
                            if (!rect) {
                                return null;
                            }

                            return (
                                <FrameCard
                                    key={frame.key}
                                    frame={frame}
                                    rect={rect}
                                    zoom={boardZoom}
                                    selected={frame.key === selectedKey}
                                    inFocus={frame.key === selectedFrameKey}
                                    dimmed={hasSelection && !focusKeys.has(frame.key) && !activeFrameKeys.has(frame.key)}
                                    onSelect={onSelect}
                                    onDragMove={handleFrameDragMove}
                                    onDragEnd={handleFrameDragEnd}
                                />
                            );
                        })}
                        {cards.map((card) => {
                            const position = positions[card.key];
                            if (!position) {
                                return null;
                            }

                            const markdown = card.object?.markdown;
                            if (markdownEditing && markdown) {
                                const editing = card.key === markdownEditing.editingKey;
                                return (
                                    <MarkdownCard
                                        key={editing ? editingCardKey : card.key}
                                        card={card}
                                        content={markdown}
                                        position={position}
                                        offset={offsetOf(card.key)}
                                        zoom={boardZoom}
                                        selected={card.key === selectedKey}
                                        related={relatedKeys.get(card.key) ?? null}
                                        dirty={dirtyKeys.has(card.key)}
                                        editing={editing}
                                        selectTitle={editing && markdownEditing.selectTitle}
                                        onSelect={onSelect}
                                        onOpen={onOpen}
                                        onStartEdit={markdownEditing.onStartEdit}
                                        onEditChange={markdownEditing.onEditChange}
                                        onAttachmentChange={markdownEditing.onAttachmentChange}
                                        onEndEdit={markdownEditing.onEndEdit}
                                        onDelete={markdownEditing.onDelete}
                                        onDragMove={handleCardDragMove}
                                        onDragEnd={handleCardDragEnd}
                                        onResize={onResizeCard}
                                    />
                                );
                            }

                            return (
                                <ObjectCard
                                    key={card.key}
                                    card={card}
                                    position={position}
                                    offset={offsetOf(card.key)}
                                    zoom={boardZoom}
                                    selected={card.key === selectedKey}
                                    related={relatedKeys.get(card.key) ?? null}
                                    dimmed={hasSelection && !focusKeys.has(card.key) && !relatedKeys.has(card.key)}
                                    dirty={dirtyKeys.has(card.key)}
                                    onSelect={onSelect}
                                    onOpen={onOpen}
                                    onDragMove={handleCardDragMove}
                                    onDragEnd={handleCardDragEnd}
                                />
                            );
                        })}
                    </div>
                </div>
            </div>
            {toolbar}
            <BoardZoomControl boardZoom={boardZoom} setBoardZoom={setBoardZoom} />
        </div>
    );
}
