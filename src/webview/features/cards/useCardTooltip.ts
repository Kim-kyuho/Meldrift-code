import { useCallback, useEffect, useRef, useState } from "react";

const tooltipDelay = 400;

export function useCardTooltip() {
    const [anchor, setAnchor] = useState<DOMRect | null>(null);
    const timerRef = useRef<number | null>(null);

    const clearTimer = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const showTooltip = useCallback((target: HTMLElement) => {
        clearTimer();
        timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            setAnchor(target.getBoundingClientRect());
        }, tooltipDelay);
    }, [clearTimer]);

    const hideTooltip = useCallback(() => {
        clearTimer();
        setAnchor(null);
    }, [clearTimer]);

    useEffect(() => clearTimer, [clearTimer]);

    return {
        anchor,
        showTooltip,
        hideTooltip,
    };
}
