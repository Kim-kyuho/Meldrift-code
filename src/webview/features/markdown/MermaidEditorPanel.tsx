import { useId, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Minus, X } from "lucide-react";

type MermaidEditorPanelProps = {
    editorRef: (element: HTMLDivElement | null) => void;
    paletteRef: (element: HTMLDivElement | null) => void;
    onClose: () => void;
};

// 포털 안의 이벤트가 React 트리를 따라 카드로 올라가 카드 선택·끌기를 일으키지 않게 막는다.
const stopPropagation = (event: SyntheticEvent) => event.stopPropagation();

// Meldrift MermaidEditorPanel. 보드는 확대·이동되므로 화면에 고정하려고 body에 그린다.
export default function MermaidEditorPanel({ editorRef, paletteRef, onClose }: MermaidEditorPanelProps) {
    const [minimized, setMinimized] = useState(false);
    const bodyId = useId();
    const toggleTitle = minimized ? "Expand Mermaid editor" : "Minimize Mermaid editor";
    const ToggleIcon = minimized ? ChevronDown : Minus;

    const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
        event.stopPropagation();
        if (event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onClose();
        }
    };

    return createPortal(
        <section
            aria-label="Mermaid editor"
            className="board-toolbar mermaid-editor-panel fixed right-3 top-14 z-50 flex max-h-[calc(100%-4.5rem)] w-96 max-w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-md border border-border bg-toolbar text-editor-foreground shadow-md"
            onPointerDown={stopPropagation}
            onMouseDown={stopPropagation}
            onClick={stopPropagation}
            onDoubleClick={stopPropagation}
            onKeyDown={handleKeyDown}
        >
            <header className="flex shrink-0 items-center justify-between px-3 pb-1 pt-2">
                <h2 className="text-xs font-semibold">Mermaid Editor</h2>
                <div className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        className="rounded p-1 hover:bg-hover"
                        onClick={() => setMinimized((current) => !current)}
                        aria-label={toggleTitle}
                        title={toggleTitle}
                        aria-expanded={!minimized}
                        aria-controls={bodyId}
                    >
                        <ToggleIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        className="rounded p-1 hover:bg-hover"
                        onClick={onClose}
                        aria-label="Close Mermaid editor"
                        title="Close Mermaid editor"
                    >
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            </header>
            <div id={bodyId} hidden={minimized} className={minimized ? "hidden" : "flex min-h-0 flex-col bg-white text-neutral-900"}>
                <div ref={editorRef} className="h-72 min-h-32 shrink border-t border-border" />
                <div ref={paletteRef} className="shrink-0" />
            </div>
        </section>,
        document.body,
    );
}
