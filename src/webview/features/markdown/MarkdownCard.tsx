import { lazy, memo, Suspense, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Rnd, type DraggableData, type Position } from "react-rnd";
import { compileMarkdown } from "@meldrift/markdown-engine";
import { cardHeightOf, cardWidthOf, type CardPosition, type CardRect } from "../../../shared/canvas-layout";
import type { AttachmentContent, MarkdownContent } from "../../../shared/code-objects";
import { markdownMinSizeOf } from "../../../shared/markdown-card-size";
import type { CanvasCardData, RelationDirection } from "../board/canvas-cards";
import MemoEditor from "./MemoEditor";
import type { DiagramFit } from "./mermaid-layout";
import TableGrid from "./TableGrid";
import { useAttachmentChange } from "./useAttachmentChange";

// Mermaid는 번들이 커서 Mermaid 카드를 그릴 때 따로 불러온다.
const MermaidDiagram = lazy(() => import("./MermaidDiagram"));

export type MarkdownEditing = {
    editingKey: string | null;
    selectTitle: boolean;
    onStartEdit: (key: string) => void;
    onEditChange: (key: string, markdown: string) => void;
    onAttachmentChange: (key: string, content: AttachmentContent) => void;
    onEndEdit: () => void;
    onDelete: (key: string) => void;
};

type MarkdownCardProps = {
    card: CanvasCardData;
    content: MarkdownContent;
    position: CardPosition;
    offset: CardPosition | null;
    zoom: number;
    selected: boolean;
    related: RelationDirection | null;
    dirty: boolean;
    editing: boolean;
    selectTitle: boolean;
    onSelect: (key: string) => void;
    onOpen: (key: string, alternate: boolean) => void;
    onStartEdit: (key: string) => void;
    onEditChange: (key: string, markdown: string) => void;
    onAttachmentChange: (key: string, content: AttachmentContent) => void;
    onEndEdit: () => void;
    onDelete: (key: string) => void;
    onDragMove: (key: string, delta: CardPosition) => void;
    onDragEnd: (key: string, delta: CardPosition) => void;
    onResize: (key: string, rect: CardRect) => void;
};

const memoColor = "#fffadc";
const dragThreshold = 3;
const blockTagNewlinePattern = /\n*(<\/?(?:p|h[1-6]|ul|ol|li|blockquote|pre|hr|br|nav|aside|section)\b[^>]*>)\n*/g;

// compileMarkdown은 블록 태그마다 줄바꿈을 넣는다. 메모는 공백을 그대로 보여 주므로(pre-wrap) 지우지 않으면 빈 줄이 생긴다.
const compileMemoContent = (markdown: string) => compileMarkdown(markdown).replace(blockTagNewlinePattern, "$1");

const isApplePlatform = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

// Meldrift와 같은 카드 삭제 단축키: macOS `Ctrl + D`, 그 밖의 OS `Delete`.
function isDeleteCardKey(event: KeyboardEvent): boolean {
    if (event.metaKey || event.altKey || event.shiftKey) {
        return false;
    }
    if (isApplePlatform()) {
        return event.ctrlKey && event.code === "KeyD";
    }
    return !event.ctrlKey && event.key === "Delete";
}

function frameClassOf(content: MarkdownContent, state: Pick<MarkdownCardProps, "selected" | "related" | "editing">): string {
    const classes = ["relative h-full w-full overflow-hidden text-neutral-900 transition-[box-shadow]"];

    if (content.type === "memo") {
        classes.push("memo-card rounded-xl p-4", state.selected || state.editing ? "shadow-xl" : "shadow-md");
    } else if (content.type === "table") {
        classes.push("rounded-xl bg-white", state.editing ? "shadow-xl" : "shadow-sm");
    } else {
        classes.push("rounded-xl border border-neutral-200 bg-white shadow-sm");
    }

    if (state.selected) {
        classes.push("card-selected");
    } else if (state.related === "outgoing") {
        classes.push("ring-2 ring-sky-400");
    } else if (state.related === "incoming") {
        classes.push("ring-2 ring-emerald-400");
    }

    return classes.join(" ");
}

function MemoView({ text }: { text: string }) {
    const html = useMemo(() => compileMemoContent(text), [text]);
    return <div className="memo-editor-content" dangerouslySetInnerHTML={{ __html: html }} />;
}

type ImageViewProps = {
    content: Extract<MarkdownContent, { type: "image" }>;
    onRatio: (ratio: number) => void;
};

function ImageView({ content, onRatio }: ImageViewProps) {
    if (!content.uri) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-4 text-center text-xs text-neutral-500">
                <span>This image address cannot be shown on the canvas.</span>
                <span className="break-all font-mono">{content.src}</span>
            </div>
        );
    }
    return (
        <img
            src={content.uri}
            alt={content.alt}
            draggable={false}
            className="h-full w-full object-contain"
            onLoad={(event) => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                if (naturalWidth > 0 && naturalHeight > 0) {
                    onRatio(naturalWidth / naturalHeight);
                }
            }}
        />
    );
}

function MarkdownCard({
    card,
    content,
    position,
    offset,
    zoom,
    selected,
    related,
    dirty,
    editing,
    selectTitle,
    onSelect,
    onOpen,
    onStartEdit,
    onEditChange,
    onAttachmentChange,
    onEndEdit,
    onDelete,
    onDragMove,
    onDragEnd,
    onResize,
}: MarkdownCardProps) {
    const draggedRef = useRef(false);
    const frameRef = useRef<HTMLDivElement>(null);
    const scheduleAttachmentChange = useAttachmentChange(card.key, editing, onAttachmentChange);
    const [resizingRect, setResizingRect] = useState<CardRect | null>(null);
    const [imageRatio, setImageRatio] = useState<number | null>(null);
    const minSize = useMemo(() => markdownMinSizeOf(content), [content]);
    const rect = resizingRect ?? { ...position, width: cardWidthOf(card), height: cardHeightOf(card) };

    // 도구줄로 새 표·Mermaid를 만들면 포커스가 도구줄에 남아 Esc가 카드에 오지 않으므로 카드로 옮긴다.
    useEffect(() => {
        const frame = frameRef.current;
        if (editing && content.type !== "memo" && frame && !frame.contains(document.activeElement)) {
            frame.focus({ preventScroll: true });
        }
    }, [editing, content.type]);

    const rectOf = (element: HTMLElement, next: Position): CardRect => ({
        x: next.x,
        y: next.y,
        width: element.offsetWidth,
        height: element.offsetHeight,
    });

    const deltaOf = (data: DraggableData): CardPosition => ({
        x: data.x - position.x,
        y: data.y - position.y,
    });

    const open = (alternate: boolean) => {
        if (content.type === "image") {
            onOpen(card.key, alternate);
            return;
        }
        onStartEdit(card.key);
    };

    // Meldrift fitCard: 그림에 맞춘 크기로 바꾸고, 그림이 제자리에 있도록 카드를 옮긴다.
    const fitDiagram = (fit: DiagramFit) => {
        const next = {
            x: Math.max(0, Math.round(rect.x + fit.dx)),
            y: Math.max(0, Math.round(rect.y + fit.dy)),
            width: fit.width,
            height: fit.height,
        };
        if (next.x !== rect.x || next.y !== rect.y || next.width !== rect.width || next.height !== rect.height) {
            onResize(card.key, next);
        }
    };

    const handleClick = (event: MouseEvent<HTMLDivElement>) => {
        if (!editing && event.target instanceof Element && event.target.closest("a")) {
            event.preventDefault();
        }
        if (draggedRef.current) {
            draggedRef.current = false;
            return;
        }
        onSelect(card.key);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (editing) {
            if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
                event.preventDefault();
                onEndEdit();
            }
            return;
        }

        if (event.target !== event.currentTarget) {
            return;
        }
        if (event.key === "Enter" && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
            event.preventDefault();
            open(event.altKey);
            return;
        }
        if (isDeleteCardKey(event) && !event.repeat) {
            event.preventDefault();
            onDelete(card.key);
        }
    };

    return (
        <Rnd
            className="select-none"
            style={{
                zIndex: selected || editing ? 3 : 2,
                translate: offset ? `${offset.x}px ${offset.y}px` : undefined,
            }}
            position={{ x: rect.x, y: rect.y }}
            size={{ width: rect.width, height: rect.height }}
            scale={zoom}
            minWidth={minSize.width}
            minHeight={minSize.height}
            lockAspectRatio={content.type === "image" && imageRatio !== null ? imageRatio : false}
            enableResizing={selected}
            resizeHandleWrapperClass="card-resize-handles"
            disableDragging={editing}
            onDragStart={() => {
                draggedRef.current = false;
            }}
            onDrag={(_event, data) => {
                const delta = deltaOf(data);
                if (Math.abs(delta.x) + Math.abs(delta.y) >= dragThreshold) {
                    draggedRef.current = true;
                }
                onDragMove(card.key, delta);
            }}
            onDragStop={(_event, data) => {
                onDragEnd(card.key, draggedRef.current ? deltaOf(data) : { x: 0, y: 0 });
            }}
            onResize={(_event, _direction, element, _delta, next) => {
                setResizingRect(rectOf(element, next));
            }}
            onResizeStop={(_event, _direction, element, _delta, next) => {
                setResizingRect(null);
                onResize(card.key, rectOf(element, next));
            }}
        >
            <div
                ref={frameRef}
                data-card-key={card.key}
                data-card-active={selected || undefined}
                data-editing={editing || undefined}
                role="button"
                tabIndex={0}
                className={frameClassOf(content, { selected, related, editing })}
                style={{
                    backgroundColor: content.type === "memo" ? memoColor : undefined,
                    cursor: editing ? "text" : undefined,
                }}
                onClick={handleClick}
                onDoubleClick={(event) => {
                    if (!editing) {
                        open(event.altKey);
                    }
                }}
                onKeyDown={handleKeyDown}
            >
                {content.type === "memo" && editing && (
                    <MemoEditor cardKey={card.key} content={content.text} selectTitle={selectTitle} onChange={onEditChange} />
                )}
                {content.type === "memo" && !editing && <MemoView text={content.text} />}
                {content.type === "mermaid" && (
                    <Suspense fallback={null}>
                        <MermaidDiagram
                            source={content.code}
                            editing={editing}
                            cardSize={{ width: rect.width, height: rect.height }}
                            onSourceChange={(code) => scheduleAttachmentChange({ type: "mermaid", code })}
                            onFit={fitDiagram}
                            onClose={onEndEdit}
                        />
                    </Suspense>
                )}
                {content.type === "table" && (
                    <div inert={!editing} className="h-full w-full">
                        <TableGrid content={content} editing={editing} onChange={scheduleAttachmentChange} />
                    </div>
                )}
                {content.type === "image" && <ImageView content={content} onRatio={setImageRatio} />}
                {dirty && (
                    <span
                        aria-label="Unsaved change"
                        className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-500"
                    />
                )}
            </div>
        </Rnd>
    );
}

export default memo(MarkdownCard);
