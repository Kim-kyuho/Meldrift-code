import { useState } from "react";

export const minBoardZoom = 0.25;
export const maxBoardZoom = 2;

export function useBoardZoom(initialZoom = 0.9) {
    const [boardZoom, setBoardZoom] = useState(initialZoom);

    return {
        boardZoom,
        setBoardZoom,
    };
}
