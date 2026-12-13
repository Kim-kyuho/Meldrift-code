import { useCallback, useRef, useState } from "react";
import type { FixedCardSize } from "../../../shared/markdown-card-size";
import { postToHost } from "../../vscode-api";

type Sizes = Record<string, FixedCardSize>;

type SizeChanges = Record<string, FixedCardSize | null>;

export function useCardSizes() {
    const [sizes, setSizes] = useState<Sizes>({});
    const sizesRef = useRef<Sizes>(sizes);

    const commit = useCallback((next: Sizes, changed: SizeChanges) => {
        sizesRef.current = next;
        setSizes(next);

        if (Object.keys(changed).length > 0) {
            postToHost({ type: "resizeObjects", sizes: changed });
        }
    }, []);

    const resetSizes = useCallback((next: Sizes) => {
        commit(next, {});
    }, [commit]);

    // 좌표 승계와 같이 옮긴다. 키가 서로 밀릴 수 있어 모든 옮김을 지금 크기 기준으로 한 번에 계산한다.
    const carrySizes = useCallback((renamed: Record<string, string>, cleared: string[]): Sizes => {
        const current = sizesRef.current;
        const next: Sizes = { ...current };
        const changed: SizeChanges = {};
        const setSize = (key: string, size: FixedCardSize | undefined) => {
            if (size === current[key]) {
                return;
            }
            if (size) {
                next[key] = size;
            } else {
                delete next[key];
            }
            changed[key] = size ?? null;
        };

        for (const [from, to] of Object.entries(renamed)) {
            setSize(to, current[from]);
        }
        for (const key of cleared) {
            setSize(key, undefined);
        }

        if (Object.keys(changed).length === 0) {
            return current;
        }
        commit(next, changed);
        return next;
    }, [commit]);

    const resizeCards = useCallback((updates: Sizes) => {
        commit({ ...sizesRef.current, ...updates }, updates);
    }, [commit]);

    const currentSizes = useCallback(() => sizesRef.current, []);

    return {
        sizes,
        resetSizes,
        carrySizes,
        resizeCards,
        currentSizes,
    };
}
