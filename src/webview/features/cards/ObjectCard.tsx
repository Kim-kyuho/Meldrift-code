import { memo, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { Rnd, type DraggableData } from "react-rnd";
import {
    cardHeight,
    cardHeightOf,
    cardRowHeight,
    cardWidthOf,
    labelPartsOf,
    shortenLabel,
    type CardPosition,
    type LayoutCard,
} from "../../../shared/canvas-layout";
import type { CanvasCardData, RelationDirection } from "../board/canvas-cards";
import CardTooltip from "./CardTooltip";
import { useCardTooltip } from "./useCardTooltip";

type ObjectCardState = {
    selected: boolean;
    related: RelationDirection | null;
    dimmed: boolean;
    dirty: boolean;
};

type ObjectCardProps = ObjectCardState & {
    card: CanvasCardData;
    position: CardPosition;
    offset: CardPosition | null;
    zoom: number;
    onSelect: (key: string) => void;
    onOpen: (key: string, alternate: boolean) => void;
    onDragMove: (key: string, delta: CardPosition) => void;
    onDragEnd: (key: string, delta: CardPosition) => void;
};

const cardColors: Record<LayoutCard["kind"], string> = {
    frame: "#ffffff",
    function: "#ffffff",
    effect: "#ffedd5",
    state: "#e0f2fe",
    prop: "#ede9fe",
    constant: "#f1f5f9",
    entity: "#fffadc",
    import: "#ffffff",
    export: "#ecfdf5",
    importer: "#ffffff",
    return: "#fce7f3",
    memo: "#fffadc",
    mermaid: "#ffffff",
    table: "#ffffff",
    image: "#ffffff",
};

const badgeClass = "shrink-0 rounded px-1 text-[10px] leading-4";
const exportBadgeClass = `${badgeClass} bg-emerald-100 font-medium text-emerald-700`;
const kindBadgeClass = `${badgeClass} bg-black/[0.06] text-neutral-600`;

const dragThreshold = 3;
const tooltipLineLength = 48;

function isLinkCard(card: CanvasCardData): boolean {
    return card.kind === "import" || card.kind === "importer";
}

function canNavigate(card: CanvasCardData): boolean {
    return Boolean(card.importer) || (card.object?.importTarget?.uris.length ?? 0) > 0;
}

function wrapLabel(label: string): string[] {
    const lines: string[] = [];
    let line = "";

    for (const part of labelPartsOf(label)) {
        if (line && `${line}${part}`.trimEnd().length > tooltipLineLength) {
            lines.push(line.trimEnd());
            line = "";
        }
        line += part;
    }
    if (line) {
        lines.push(line.trimEnd());
    }

    return lines;
}

function titleLinesOf(head: string, label: string): string[] {
    if (shortenLabel(label) === label) {
        return [`${head} ${label}`.trim()];
    }
    return [head, ...wrapLabel(label)];
}

function tooltipOf(card: CanvasCardData): string {
    const lines: string[] = [];

    if (card.importer) {
        lines.push(card.importer.label);
        if (card.importer.names.length > 0) {
            lines.push(`Uses: ${card.importer.names.join(", ")}`);
        }
        return lines.join("\n");
    }

    if (card.codeExport) {
        lines.push(...titleLinesOf(card.badge, card.label));
        if (card.codeExport.name !== card.label) {
            lines.push(`as ${card.codeExport.name}`);
        }
        if (!card.codeExport.targetKey) {
            lines.push("Definition not found");
        }
        return lines.join("\n");
    }

    const object = card.object;
    if (!object) {
        return card.label;
    }

    lines.push(...titleLinesOf(`${card.exported ? "export " : ""}${card.badge}`, card.label));

    if (object.importTarget) {
        lines.push(`from "${object.importTarget.specifier}"`);
        if (object.importTarget.names.length > 0) {
            lines.push(object.importTarget.names.join(", "));
        }
        if (object.importTarget.uris.length === 0) {
            lines.push("Source not found");
        }
    }

    if (object.returnItems && object.returnItems.length > 0) {
        lines.push(object.returnItems.join("\n"));
    }

    if (card.missingDeps.length > 0) {
        lines.push(`Dependencies without a card: ${card.missingDeps.join(", ")}`);
    }

    return lines.join("\n");
}

function cardClassOf(card: CanvasCardData, state: ObjectCardState): string {
    const classes = [
        "relative flex h-full w-full flex-col rounded-lg px-3 text-[13px] text-neutral-900 shadow-sm",
        "transition-[opacity,box-shadow,border-color]",
    ];

    classes.push(isLinkCard(card) ? "border border-dashed" : "border");
    classes.push("border-neutral-300 hover:border-neutral-600 hover:shadow-md");

    if (state.selected) {
        classes.push("card-selected");
    } else if (state.related === "outgoing") {
        classes.push("ring-2 ring-sky-400");
    } else if (state.related === "incoming") {
        classes.push("ring-2 ring-emerald-400");
    }

    return classes.join(" ");
}

function ObjectCard({
    card,
    position,
    offset,
    zoom,
    onSelect,
    onOpen,
    onDragMove,
    onDragEnd,
    ...state
}: ObjectCardProps) {
    const draggedRef = useRef(false);
    const navigable = canNavigate(card);
    const { anchor: tooltipAnchor, showTooltip, hideTooltip } = useCardTooltip();

    const deltaOf = (data: DraggableData): CardPosition => ({
        x: data.x - position.x,
        y: data.y - position.y,
    });

    const handleClick = () => {
        if (draggedRef.current) {
            draggedRef.current = false;
            return;
        }
        onSelect(card.key);
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === "Enter") {
            event.preventDefault();
            onOpen(card.key, event.altKey);
        }
    };

    const handleNavigate = (event: MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        onOpen(card.key, event.altKey);
    };

    return (
        <Rnd
            className="select-none"
            style={{
                zIndex: state.selected ? 3 : 2,
                translate: offset ? `${offset.x}px ${offset.y}px` : undefined,
            }}
            position={position}
            size={{ width: cardWidthOf(card), height: cardHeightOf(card) }}
            scale={zoom}
            enableResizing={false}
            cancel=".card-action"
            onDragStart={() => {
                draggedRef.current = false;
                hideTooltip();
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
        >
            <div
                data-card-key={card.key}
                role="button"
                tabIndex={0}
                className={cardClassOf(card, state)}
                style={{
                    backgroundColor: cardColors[card.kind],
                    opacity: state.dimmed ? 0.35 : 1,
                }}
                onClick={handleClick}
                onDoubleClick={(event) => onOpen(card.key, event.altKey)}
                onKeyDown={handleKeyDown}
                onMouseEnter={(event) => showTooltip(event.currentTarget)}
                onMouseLeave={hideTooltip}
                onMouseDown={hideTooltip}
                onWheel={hideTooltip}
            >
                <div className="flex shrink-0 items-center gap-1.5" style={{ height: cardHeight }}>
                    {card.exported && <span className={exportBadgeClass}>export</span>}
                    {card.badge && (
                        <span className={card.kind === "export" ? exportBadgeClass : kindBadgeClass}>{card.badge}</span>
                    )}
                    {card.label && <span className="flex-1 whitespace-nowrap">{shortenLabel(card.label)}</span>}
                    {isLinkCard(card) && (
                        <button
                            type="button"
                            className="card-action -mr-1 ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 disabled:opacity-40"
                            disabled={!navigable}
                            onClick={handleNavigate}
                            aria-label={`Open ${card.label}`}
                        >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
                {card.rows.length > 0 && (
                    <ul className="min-w-0 font-mono text-[12px] text-neutral-700">
                        {card.rows.map((row) => (
                            <li
                                key={row}
                                className="whitespace-nowrap"
                                style={{ height: cardRowHeight, lineHeight: `${cardRowHeight}px` }}
                            >
                                {row}
                            </li>
                        ))}
                    </ul>
                )}
                {state.dirty && (
                    <span
                        aria-label="Unsaved change"
                        className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500"
                    />
                )}
                {tooltipAnchor && <CardTooltip text={tooltipOf(card)} anchor={tooltipAnchor} />}
            </div>
        </Rnd>
    );
}

export default memo(ObjectCard);
