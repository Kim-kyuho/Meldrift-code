import { useMemo } from "react";
import { GripVertical, X } from "lucide-react";
import type { CodeObject } from "../../../shared/code-objects";
import { firstMovableIndex, sectionRowsOf } from "./section-order";
import { sectionRowHeight, useSectionReorder } from "./useSectionReorder";

type SectionOrderPanelProps = {
    objects: CodeObject[];
    selectedKey: string | null;
    onReorder: (keys: string[]) => void;
    onFocusSection: (key: string) => void;
    onClose: () => void;
};

const visibleRows = 10;
const levelIndent = 12;

export default function SectionOrderPanel({ objects, selectedKey, onReorder, onFocusSection, onClose }: SectionOrderPanelProps) {
    const rows = useMemo(() => sectionRowsOf(objects), [objects]);
    const { listRef, previewRows, draggingKeys, dragOffsetY, handleDragStart, handleRowClick } = useSectionReorder({
        rows,
        onReorder,
        onFocusSection,
    });
    const topLevel = Math.min(...rows.map((row) => row.level ?? 1));
    const movableFrom = firstMovableIndex(rows);

    return (
        <div className="board-toolbar absolute left-3 top-14 z-40 w-80 rounded-md border border-border bg-toolbar text-editor-foreground shadow-md">
            <header className="flex items-center justify-between px-3 pb-1 pt-2">
                <h2 className="text-xs font-semibold">Section Order</h2>
                <button
                    type="button"
                    className="rounded p-1 hover:bg-hover"
                    onClick={onClose}
                    aria-label="Close section order"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </header>
            {rows.length === 0 ? (
                <p className="px-3 pb-3 pt-1 text-xs text-muted">No sections exist.</p>
            ) : (
                <>
                    <div
                        ref={listRef}
                        style={{ maxHeight: `${sectionRowHeight * visibleRows}px` }}
                        className="overflow-y-auto overflow-x-hidden px-1.5"
                    >
                        {previewRows.map((row) => {
                            const dragging = draggingKeys.has(row.key);
                            const movable = rows.indexOf(row) >= movableFrom;

                            return (
                                <div
                                    key={row.key}
                                    style={{
                                        height: `${sectionRowHeight}px`,
                                        paddingLeft: `${((row.level ?? topLevel) - topLevel) * levelIndent}px`,
                                        ...(dragging
                                            ? { transform: `translateY(${dragOffsetY}px)`, position: "relative" as const, zIndex: 10 }
                                            : {}),
                                    }}
                                    className={`flex items-center gap-1 rounded ${
                                        dragging ? "bg-hover shadow-md" : "hover:bg-hover"
                                    } ${row.key === selectedKey ? "text-sky-500" : ""}`}
                                    onClick={() => handleRowClick(row.key)}
                                >
                                    <span
                                        role="button"
                                        tabIndex={-1}
                                        aria-label={`Move ${row.title}`}
                                        className={`flex h-6 w-5 shrink-0 items-center justify-center text-muted ${
                                            movable ? "cursor-grab active:cursor-grabbing" : "invisible"
                                        }`}
                                        style={{ touchAction: "none" }}
                                        onPointerDown={(event) => handleDragStart(event, row.key)}
                                    >
                                        <GripVertical className="h-3.5 w-3.5" />
                                    </span>
                                    <span className="min-w-0 flex-1 truncate text-xs">
                                        {row.title || "(empty)"}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                    <p className="px-3 pb-2 pt-1 text-[11px] text-muted">
                        Drag the handle to reorder. Subsections move with their section.
                    </p>
                </>
            )}
        </div>
    );
}
