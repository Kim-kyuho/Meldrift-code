import { LayoutGrid, LoaderCircle, Waypoints } from "lucide-react";
import type { CodeRelationKind } from "../../../shared/code-objects";
import { relationStyles } from "./BoardRelationsLayer";

type CanvasToolbarProps = {
    showAllRelations: boolean;
    indexing: boolean;
    onToggleRelations: () => void;
    onRearrange: () => void;
};

const legendItems: { kind: CodeRelationKind; label: string }[] = [
    { kind: "call", label: "call" },
    { kind: "read", label: "read" },
    { kind: "write", label: "write" },
    { kind: "type", label: "type" },
    { kind: "trigger", label: "trigger" },
    { kind: "import", label: "import" },
    { kind: "export", label: "export" },
];

export const toolbarButtonClass =
    "inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-toolbar px-2.5 text-xs text-editor-foreground shadow-sm transition hover:bg-hover";

export default function CanvasToolbar({
    showAllRelations,
    indexing,
    onToggleRelations,
    onRearrange,
}: CanvasToolbarProps) {
    return (
        <>
            <div className="board-toolbar absolute left-3 top-3 z-30 flex select-none flex-wrap items-center gap-2">
                <button
                    type="button"
                    className={`${toolbarButtonClass} ${showAllRelations ? "border-sky-500 text-sky-500" : ""}`}
                    aria-pressed={showAllRelations}
                    onClick={onToggleRelations}
                    title="Show relations of every card"
                >
                    <Waypoints className="h-3.5 w-3.5" />
                    All relations
                </button>
                <button
                    type="button"
                    className={toolbarButtonClass}
                    onClick={onRearrange}
                    title="Place every card in the default layout"
                >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Rearrange
                </button>
                {indexing && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        Indexing imports
                    </span>
                )}
            </div>
            <div className="board-toolbar absolute bottom-5 left-3 z-30 flex select-none flex-wrap items-center gap-3 rounded-md border border-border bg-toolbar px-2.5 py-1.5 text-[11px] text-muted shadow-sm">
                {legendItems.map((item) => {
                    const style = relationStyles[item.kind];
                    return (
                        <span key={item.kind} className="inline-flex items-center gap-1">
                            <svg width="18" height="6" aria-hidden="true">
                                <line
                                    x1="0"
                                    y1="3"
                                    x2="18"
                                    y2="3"
                                    stroke={style.color}
                                    strokeWidth={style.width}
                                    strokeDasharray={style.dash}
                                />
                            </svg>
                            {item.label}
                        </span>
                    );
                })}
            </div>
        </>
    );
}
