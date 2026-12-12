import type { Dispatch, SetStateAction } from "react";
import { Minus, Plus } from "lucide-react";
import { maxBoardZoom, minBoardZoom } from "./useBoardZoom";

type BoardZoomControlProps = {
    boardZoom: number;
    setBoardZoom: Dispatch<SetStateAction<number>>;
};

const buttonClass =
    "flex h-8 w-8 items-center justify-center rounded-md border border-border bg-toolbar text-editor-foreground shadow-sm transition hover:bg-hover";

export default function BoardZoomControl({ boardZoom, setBoardZoom }: BoardZoomControlProps) {
    const changeZoom = (amount: number) => {
        setBoardZoom((previous) => Math.min(maxBoardZoom, Math.max(minBoardZoom, Number((previous + amount).toFixed(2)))));
    };

    return (
        <div className="board-toolbar absolute bottom-5 right-5 z-30 flex select-none items-center gap-2">
            <button
                type="button"
                className={buttonClass}
                onClick={() => changeZoom(-0.05)}
                aria-label="Zoom out"
            >
                <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-10 text-center text-xs font-semibold text-editor-foreground">
                {Math.round(boardZoom * 100)}%
            </span>
            <button
                type="button"
                className={buttonClass}
                onClick={() => changeZoom(0.05)}
                aria-label="Zoom in"
            >
                <Plus className="h-4 w-4" />
            </button>
        </div>
    );
}
