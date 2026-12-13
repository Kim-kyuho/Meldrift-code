import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { firstMovableIndex, moveSectionBlock, sectionBlockEnd, type SectionRow } from "./section-order";

type UseSectionReorderOptions = {
    rows: SectionRow[];
    onReorder: (keys: string[]) => void;
    onFocusSection: (key: string) => void;
};

type DragState = {
    key: string;
    fromIndex: number;
    blockSize: number;
};

export const sectionRowHeight = 36;

// 이 안에서 끝난 입력은 끌기가 아니라 누른 것으로 본다.
const dragThreshold = 4;

export function useSectionReorder({ rows, onReorder, onFocusSection }: UseSectionReorderOptions) {
    const [drag, setDrag] = useState<DragState | null>(null);
    const [dropIndex, setDropIndex] = useState<number | null>(null);
    const [dragOffsetY, setDragOffsetY] = useState(0);
    const listRef = useRef<HTMLDivElement | null>(null);
    const dragStartYRef = useRef(0);
    // 줄의 위쪽 끝에서 얼마나 아래를 잡았는지. 잡은 지점을 포인터에 붙여 두는 데 쓴다.
    const grabOffsetRef = useRef(0);
    // 끌고 난 뒤 따라오는 click을 걸러야 해서 다음 pointerdown까지 유지한다.
    const draggedRef = useRef(false);

    // 놓기 전까지는 미리보기다.
    const previewRows = useMemo(() => {
        if (!drag || dropIndex === null) {
            return rows;
        }
        return moveSectionBlock(rows, drag.fromIndex, dropIndex);
    }, [drag, dropIndex, rows]);

    const draggingKeys = useMemo(() => {
        if (!drag) {
            return new Set<string>();
        }
        return new Set(rows.slice(drag.fromIndex, drag.fromIndex + drag.blockSize).map((row) => row.key));
    }, [drag, rows]);

    const contentYOf = useCallback((clientY: number) => {
        const listElement = listRef.current;
        if (!listElement) {
            return null;
        }
        return clientY - listElement.getBoundingClientRect().top + listElement.scrollTop;
    }, []);

    // 놓일 자리와, 그 자리에서 포인터까지의 거리를 함께 구한다.
    const dragPositionOf = useCallback((clientY: number, state: DragState) => {
        const contentY = contentYOf(clientY);
        if (contentY === null) {
            return null;
        }

        const minIndex = firstMovableIndex(rows);
        const maxIndex = rows.length - state.blockSize;
        const top = contentY - grabOffsetRef.current;
        const index = Math.min(Math.max(Math.round(top / sectionRowHeight), minIndex), maxIndex);
        const clampedTop = Math.min(Math.max(top, minIndex * sectionRowHeight), maxIndex * sectionRowHeight);

        return { index, offsetY: clampedTop - index * sectionRowHeight };
    }, [contentYOf, rows]);

    // 끌기는 window에서 듣는다. 미리보기로 DOM 순서가 바뀌어도, 패널 밖으로 나가도 입력을 놓치지 않는다.
    useEffect(() => {
        if (!drag) {
            return;
        }

        const handleMove = (event: PointerEvent) => {
            if (!draggedRef.current && Math.abs(event.clientY - dragStartYRef.current) < dragThreshold) {
                return;
            }

            draggedRef.current = true;
            const position = dragPositionOf(event.clientY, drag);
            if (position) {
                setDropIndex(position.index);
                setDragOffsetY(position.offsetY);
            }
        };

        const handleEnd = (event: PointerEvent) => {
            const position = draggedRef.current ? dragPositionOf(event.clientY, drag) : null;

            setDrag(null);
            setDropIndex(null);
            setDragOffsetY(0);

            if (position && position.index !== drag.fromIndex) {
                onReorder(moveSectionBlock(rows, drag.fromIndex, position.index).map((row) => row.key));
            }
        };

        window.addEventListener("pointermove", handleMove);
        window.addEventListener("pointerup", handleEnd);
        window.addEventListener("pointercancel", handleEnd);

        return () => {
            window.removeEventListener("pointermove", handleMove);
            window.removeEventListener("pointerup", handleEnd);
            window.removeEventListener("pointercancel", handleEnd);
        };
    }, [drag, dragPositionOf, onReorder, rows]);

    const handleDragStart = (event: ReactPointerEvent<HTMLElement>, key: string) => {
        const fromIndex = rows.findIndex((row) => row.key === key);
        if (event.button !== 0 || fromIndex < firstMovableIndex(rows)) {
            return;
        }

        const contentY = contentYOf(event.clientY);
        dragStartYRef.current = event.clientY;
        grabOffsetRef.current = contentY === null ? sectionRowHeight / 2 : contentY - fromIndex * sectionRowHeight;
        draggedRef.current = false;
        setDrag({ key, fromIndex, blockSize: sectionBlockEnd(rows, fromIndex) - fromIndex });
        setDropIndex(fromIndex);
        setDragOffsetY(0);
    };

    const handleRowClick = (key: string) => {
        if (draggedRef.current) {
            return;
        }
        onFocusSection(key);
    };

    return {
        listRef,
        previewRows,
        draggingKeys,
        dragOffsetY,
        handleDragStart,
        handleRowClick,
    };
}
