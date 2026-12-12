import { memo } from "react";
import { Rnd, type DraggableData } from "react-rnd";
import {
    regionHeaderHeight,
    type CanvasRegionKind,
    type CardPosition,
    type CardRect,
} from "../../../shared/canvas-layout";

type RegionCardProps = {
    region: CanvasRegionKind;
    count: number;
    rect: CardRect;
    zoom: number;
    onDragMove: (region: CanvasRegionKind, delta: CardPosition) => void;
    onDragEnd: (region: CanvasRegionKind, delta: CardPosition) => void;
};

type RegionStyle = {
    title: string;
    description: string;
    color: string;
    border: string;
    background: string;
};

const regionStyles: Record<CanvasRegionKind, RegionStyle> = {
    import: {
        title: "Import",
        description: "Comes in from other modules",
        color: "#64748b",
        border: "rgba(100, 116, 139, 0.35)",
        background: "rgba(100, 116, 139, 0.05)",
    },
    internal: {
        title: "Internal",
        description: "Written in this file",
        color: "#0284c7",
        border: "rgba(14, 165, 233, 0.3)",
        background: "rgba(14, 165, 233, 0.03)",
    },
    export: {
        title: "Export",
        description: "Goes out, and the files that use it",
        color: "#059669",
        border: "rgba(16, 185, 129, 0.4)",
        background: "rgba(16, 185, 129, 0.05)",
    },
};

function RegionCard({ region, count, rect, zoom, onDragMove, onDragEnd }: RegionCardProps) {
    const style = regionStyles[region];

    const deltaOf = (data: DraggableData): CardPosition => ({
        x: data.x - rect.x,
        y: data.y - rect.y,
    });

    return (
        <Rnd
            style={{ zIndex: 0, pointerEvents: "none" }}
            position={{ x: rect.x, y: rect.y }}
            size={{ width: rect.width, height: rect.height }}
            scale={zoom}
            enableResizing={false}
            dragHandleClassName="region-handle"
            onDrag={(_event, data) => onDragMove(region, deltaOf(data))}
            onDragStop={(_event, data) => onDragEnd(region, deltaOf(data))}
        >
            <div
                className="h-full w-full rounded-2xl border-2 border-dashed"
                style={{ borderColor: style.border, backgroundColor: style.background }}
            >
                <div className="flex items-center px-2" style={{ height: regionHeaderHeight }}>
                    <div
                        data-region-handle="true"
                        title={style.description}
                        className="region-handle inline-flex cursor-grab select-none items-center gap-2 rounded-md px-2 py-0.5 text-sm font-semibold"
                        style={{ color: style.color, pointerEvents: "auto" }}
                    >
                        <span>{style.title}</span>
                        <span className="text-xs font-normal opacity-75">{count}</span>
                    </div>
                </div>
            </div>
        </Rnd>
    );
}

export default memo(RegionCard);
