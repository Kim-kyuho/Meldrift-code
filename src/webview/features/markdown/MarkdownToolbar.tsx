import { ImageIcon, LayoutGrid, ListOrdered, Plus, Table2, Trash2, Workflow, type LucideIcon } from "lucide-react";
import type { NewAttachmentKind } from "../../../shared/protocol";
import { toolbarButtonClass } from "../board/CanvasToolbar";

type MarkdownToolbarProps = {
    canDelete: boolean;
    orderOpen: boolean;
    onCreate: () => void;
    onCreateAttachment: (kind: NewAttachmentKind) => void;
    onDelete: () => void;
    onToggleOrder: () => void;
    onRearrange: () => void;
};

const attachmentButtons: { kind: NewAttachmentKind; label: string; title: string; Icon: LucideIcon }[] = [
    { kind: "table", label: "Table", title: "Add a table to the selected section", Icon: Table2 },
    { kind: "mermaid", label: "Mermaid", title: "Add a Mermaid diagram to the selected section", Icon: Workflow },
    { kind: "image", label: "Image", title: "Add an image file to the selected section", Icon: ImageIcon },
];

export default function MarkdownToolbar({
    canDelete,
    orderOpen,
    onCreate,
    onCreateAttachment,
    onDelete,
    onToggleOrder,
    onRearrange,
}: MarkdownToolbarProps) {
    return (
        <div className="board-toolbar absolute left-3 top-3 z-30 flex select-none flex-wrap items-center gap-2">
            <button
                type="button"
                className={toolbarButtonClass}
                onClick={onCreate}
                title="Add a section after the selected one"
            >
                <Plus className="h-3.5 w-3.5" />
                New memo
            </button>
            {attachmentButtons.map(({ kind, label, title, Icon }) => (
                <button
                    key={kind}
                    type="button"
                    className={toolbarButtonClass}
                    onClick={() => onCreateAttachment(kind)}
                    title={title}
                >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                </button>
            ))}
            <button
                type="button"
                className={`${toolbarButtonClass} disabled:opacity-40`}
                disabled={!canDelete}
                onClick={onDelete}
                title="Delete the selected card from the file"
            >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
            </button>
            <button
                type="button"
                className={`${toolbarButtonClass} ${orderOpen ? "border-sky-500 text-sky-500" : ""}`}
                aria-pressed={orderOpen}
                onClick={onToggleOrder}
                title="Change the order of sections in the file"
            >
                <ListOrdered className="h-3.5 w-3.5" />
                Order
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
        </div>
    );
}
