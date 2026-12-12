import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type CardTooltipProps = {
    text: string;
    anchor: DOMRect;
};

type TooltipPosition = {
    left: number;
    top: number;
};

const tooltipGap = 6;
const viewportMargin = 8;

function positionOf(anchor: DOMRect, width: number, height: number): TooltipPosition {
    const below = anchor.bottom + tooltipGap;
    const top = below + height <= window.innerHeight - viewportMargin
        ? below
        : Math.max(viewportMargin, anchor.top - tooltipGap - height);
    const left = Math.max(viewportMargin, Math.min(anchor.left, window.innerWidth - viewportMargin - width));

    return { left, top };
}

export default function CardTooltip({ text, anchor }: CardTooltipProps) {
    const tooltipRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState<TooltipPosition | null>(null);

    useLayoutEffect(() => {
        const element = tooltipRef.current;
        if (!element) {
            return;
        }

        const { width, height } = element.getBoundingClientRect();
        setPosition(positionOf(anchor, width, height));
    }, [anchor, text]);

    return createPortal(
        <div
            ref={tooltipRef}
            role="tooltip"
            className="pointer-events-none fixed z-50 whitespace-pre rounded border border-tooltip-border bg-tooltip px-2 py-1 text-xs leading-5 text-tooltip-foreground shadow-md"
            style={{
                left: position?.left ?? 0,
                top: position?.top ?? 0,
                visibility: position ? "visible" : "hidden",
            }}
        >
            {text}
        </div>,
        document.body,
    );
}
