import { useCallback, useEffect, useRef } from "react";
import type { AttachmentContent } from "../../../shared/code-objects";

const changeDelay = 300;

// 표·Mermaid 편집 내용을 300ms 모아 보낸다. 편집이 끝나거나 카드가 사라지면 남은 내용을 바로 보낸다.
export function useAttachmentChange(
    cardKey: string,
    editing: boolean,
    onChange: (key: string, content: AttachmentContent) => void,
) {
    const cardKeyRef = useRef(cardKey);
    const onChangeRef = useRef(onChange);
    const pendingRef = useRef<AttachmentContent | null>(null);
    const timerRef = useRef<number | null>(null);

    useEffect(() => {
        cardKeyRef.current = cardKey;
        onChangeRef.current = onChange;
    });

    const flush = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }

        const pending = pendingRef.current;
        pendingRef.current = null;
        if (pending) {
            onChangeRef.current(cardKeyRef.current, pending);
        }
    }, []);

    const scheduleChange = useCallback((content: AttachmentContent) => {
        pendingRef.current = content;
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(flush, changeDelay);
    }, [flush]);

    useEffect(() => {
        if (!editing) {
            flush();
        }
    }, [editing, flush]);

    useEffect(() => flush, [flush]);

    return scheduleChange;
}
