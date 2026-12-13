import { PointerEvent as ReactPointerEvent, RefObject, useEffect, useRef, useState } from "react";
import { getWheelDelta } from "./wheel-delta";

type BoardPanState = {
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
    isDragging: boolean;
};

type UseBoardScrollOptions = {
    boardScrollRef: RefObject<HTMLDivElement | null>;
};

// iPadOS는 트랙패드·마우스 스크롤을 네이티브 스크롤 뷰로 움직이고, wheel은 제스처의 첫 이벤트만 막을 수 있다.
// 직접 옮기면 긴 제스처 도중 네이티브 스크롤과 엇갈려 손을 떼면 원래 위치로 되돌아가므로 브라우저에 맡긴다.
// 터치 기기이면서 Safari 제스처 이벤트가 있으면 iPadOS(iPhone 포함)의 WebKit이다.
const usesNativeWheelScroll = () => navigator.maxTouchPoints > 0 && "GestureEvent" in window;

// 선택·편집 중인 카드 안의 wheel은 카드 내용(긴 메모, 표, 다이어그램)이 먼저 스크롤하도록 브라우저에 맡긴다.
const isInsideActiveCard = (target: EventTarget | null) =>
    target instanceof Element && Boolean(target.closest("[data-card-active='true'], [data-editing='true']"));

export function useBoardScroll({ boardScrollRef }: UseBoardScrollOptions) {
    const [boardPanning, setBoardPanning] = useState(false);
    const boardPanRef = useRef<BoardPanState | null>(null);
    const boardPanClearTimerRef = useRef<number | null>(null);

    const clearBoardPanMode = () => {
        if (boardPanClearTimerRef.current) {
            window.clearTimeout(boardPanClearTimerRef.current);
            boardPanClearTimerRef.current = null;
        }

        delete document.documentElement.dataset.boardPanning;
    };

    const canStartBoardPan = (target: EventTarget | null) => {
        const targetElement = target instanceof Element ? target : null;

        if (!targetElement) {
            return false;
        }

        return !targetElement.closest(
            "[data-card-key], .card-resize-handles, [data-frame-handle='true'], [data-region-handle='true'], .board-toolbar, button, input, textarea, a, [contenteditable='true']"
        );
    };

    const handleBoardPanStart = (event: ReactPointerEvent<HTMLElement>) => {
        if (event.pointerType !== "mouse" || event.button !== 0) {
            return;
        }

        if (!canStartBoardPan(event.target)) {
            return;
        }

        clearBoardPanMode();
        boardPanRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            scrollLeft: event.currentTarget.scrollLeft,
            scrollTop: event.currentTarget.scrollTop,
            isDragging: false,
        };
    };

    const handleBoardPanMove = (event: ReactPointerEvent<HTMLElement>) => {
        const panState = boardPanRef.current;

        if (!panState || panState.pointerId !== event.pointerId) {
            return;
        }

        const deltaX = event.clientX - panState.startX;
        const deltaY = event.clientY - panState.startY;
        const moved = Math.hypot(deltaX, deltaY);

        if (!panState.isDragging) {
            if (moved < 5) {
                return;
            }

            panState.isDragging = true;
            setBoardPanning(true);
            event.currentTarget.setPointerCapture(event.pointerId);
        }

        document.documentElement.dataset.boardPanning = "true";
        event.preventDefault();

        event.currentTarget.scrollLeft = panState.scrollLeft - deltaX;
        event.currentTarget.scrollTop = panState.scrollTop - deltaY;
    };

    const handleBoardPanEnd = (event: ReactPointerEvent<HTMLElement>) => {
        const panState = boardPanRef.current;

        if (!panState || panState.pointerId !== event.pointerId) {
            return;
        }

        boardPanRef.current = null;
        setBoardPanning(false);

        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }

        if (panState.isDragging) {
            boardPanClearTimerRef.current = window.setTimeout(() => {
                clearBoardPanMode();
            }, 160);
            return;
        }

        clearBoardPanMode();
    };

    useEffect(() => {
        return () => {
            if (boardPanClearTimerRef.current) {
                window.clearTimeout(boardPanClearTimerRef.current);
            }

            delete document.documentElement.dataset.boardPanning;
        };
    }, []);

    // 트랙패드 두 손가락 이동과 마우스 휠로 보드를 패닝한다.
    useEffect(() => {
        const boardScrollElement = boardScrollRef.current;
        if (!boardScrollElement || usesNativeWheelScroll()) {
            return;
        }

        const handleWheel = (event: WheelEvent) => {
            // ctrlKey가 붙은 wheel은 트랙패드 핀치라 useBoardPinchZoom이 줌으로 처리한다.
            if (event.ctrlKey || event.defaultPrevented || isInsideActiveCard(event.target)) {
                return;
            }
            event.preventDefault();

            const delta = getWheelDelta(event, boardScrollElement);
            // Windows·Linux의 Shift + 마우스 휠은 세로 이동량만 오므로 가로 이동으로 바꾼다.
            const horizontalWheel = event.shiftKey && delta.x === 0;
            boardScrollElement.scrollLeft += horizontalWheel ? delta.y : delta.x;
            boardScrollElement.scrollTop += horizontalWheel ? 0 : delta.y;
        };

        boardScrollElement.addEventListener("wheel", handleWheel, { passive: false });
        return () => boardScrollElement.removeEventListener("wheel", handleWheel);
    }, [boardScrollRef]);

    return {
        boardPanning,
        handleBoardPanStart,
        handleBoardPanMove,
        handleBoardPanEnd,
    };
}
