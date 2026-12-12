import { memo, useRef } from "react";
import { Rnd, type DraggableData } from "react-rnd";
import { frameHeaderHeight, type CardPosition, type CardRect } from "../../../shared/canvas-layout";
import type { CanvasFrameData } from "../board/canvas-cards";

type FrameCardProps = {
    frame: CanvasFrameData;
    rect: CardRect;
    zoom: number;
    selected: boolean;
    inFocus: boolean;
    dimmed: boolean;
    onSelect: (key: string) => void;
    onDragMove: (key: string, delta: CardPosition) => void;
    onDragEnd: (key: string, delta: CardPosition) => void;
};

const dragThreshold = 3;

function frameBorderClassOf(selected: boolean, inFocus: boolean): string {
    if (selected) {
        return "card-selected border-sky-500";
    }
    if (inFocus) {
        return "border-sky-400";
    }
    return "border-line-number/50";
}

function FrameCard({
    frame,
    rect,
    zoom,
    selected,
    inFocus,
    dimmed,
    onSelect,
    onDragMove,
    onDragEnd,
}: FrameCardProps) {
    const draggedRef = useRef(false);

    const deltaOf = (data: DraggableData): CardPosition => ({
        x: data.x - rect.x,
        y: data.y - rect.y,
    });

    const handleClick = () => {
        if (draggedRef.current) {
            draggedRef.current = false;
            return;
        }
        onSelect(frame.key);
    };

    return (
        <Rnd
            style={{ zIndex: 1, pointerEvents: "none" }}
            position={{ x: rect.x, y: rect.y }}
            size={{ width: rect.width, height: rect.height }}
            scale={zoom}
            enableResizing={false}
            dragHandleClassName="frame-handle"
            onDragStart={() => {
                draggedRef.current = false;
            }}
            onDrag={(_event, data) => {
                const delta = deltaOf(data);
                if (Math.abs(delta.x) + Math.abs(delta.y) >= dragThreshold) {
                    draggedRef.current = true;
                }
                onDragMove(frame.key, delta);
            }}
            onDragStop={(_event, data) => {
                onDragEnd(frame.key, draggedRef.current ? deltaOf(data) : { x: 0, y: 0 });
            }}
        >
            <div
                className={`h-full w-full rounded-xl border-2 bg-editor/40 transition-opacity ${frameBorderClassOf(selected, inFocus)}`}
                style={{ opacity: dimmed ? 0.35 : 1 }}
            >
                <div
                    data-frame-handle="true"
                    data-frame-key={frame.key}
                    title={`${frame.exported ? "export " : ""}${frame.detail} ${frame.name}`}
                    className="frame-handle flex cursor-grab items-center gap-2 truncate px-3 text-xs font-semibold text-editor-foreground"
                    style={{ height: frameHeaderHeight, pointerEvents: "auto" }}
                    onClick={handleClick}
                >
                    {frame.exported && (
                        <span className="shrink-0 rounded bg-emerald-100 px-1 text-[10px] font-medium leading-4 text-emerald-700">
                            export
                        </span>
                    )}
                    <span className="shrink-0 rounded bg-hover px-1 text-[10px] font-normal leading-4 text-muted">
                        {frame.detail}
                    </span>
                    <span className="truncate">{frame.name}</span>
                </div>
            </div>
        </Rnd>
    );
}

export default memo(FrameCard);
