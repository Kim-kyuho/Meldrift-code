import type { FixedCardSize } from "../../../shared/markdown-card-size";
import type { DiagramFit } from "./mermaid-layout";
import MermaidEditorPanel from "./MermaidEditorPanel";
import { useMermaidDiagram } from "./useMermaidDiagram";

type MermaidDiagramProps = {
    source: string;
    editing: boolean;
    cardSize: FixedCardSize;
    onSourceChange: (source: string) => void;
    onFit: (fit: DiagramFit) => void;
    onClose: () => void;
};

export default function MermaidDiagram({ source, editing, cardSize, onSourceChange, onFit, onClose }: MermaidDiagramProps) {
    const { setRendererHost, setEditorHost, setPaletteHost } = useMermaidDiagram({
        source,
        editing,
        cardSize,
        onSourceChange,
        onFit,
    });

    return (
        <>
            {/* 편집 중이 아니면 그림을 건드리지 않고 카드 선택·이동·편집 시작만 받는다(Meldrift MermaidCard와 같다). */}
            <div ref={setRendererHost} inert={!editing} className="mermaid-card-diagram h-full w-full" />
            {editing && <MermaidEditorPanel editorRef={setEditorHost} paletteRef={setPaletteHost} onClose={onClose} />}
        </>
    );
}
