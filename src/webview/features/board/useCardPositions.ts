import { useCallback, useRef, useState } from "react";
import { placeMissingCards, type CardPosition, type LayoutCard } from "../../../shared/canvas-layout";
import { postToHost } from "../../vscode-api";

type Positions = Record<string, CardPosition>;

export function useCardPositions() {
    const [positions, setPositions] = useState<Positions>({});
    const positionsRef = useRef<Positions>(positions);

    const commit = useCallback((next: Positions, changed: Positions) => {
        positionsRef.current = next;
        setPositions(next);

        if (Object.keys(changed).length > 0) {
            postToHost({ type: "moveObjects", positions: changed });
        }
    }, []);

    const resetPositions = useCallback((next: Positions) => {
        positionsRef.current = next;
        setPositions(next);
    }, []);

    const arrangeCards = useCallback((cards: LayoutCard[], carried: Positions, cleared: string[] = []) => {
        const base = { ...positionsRef.current, ...carried };
        for (const key of cleared) {
            delete base[key];
        }
        const added = placeMissingCards(cards, base);
        const changed = { ...carried, ...added };

        if (Object.keys(changed).length === 0) {
            return;
        }
        commit({ ...base, ...added }, changed);
    }, [commit]);

    const rearrangeCards = useCallback((cards: LayoutCard[]): Positions => {
        const next = placeMissingCards(cards, {});
        commit(next, next);
        return next;
    }, [commit]);

    const moveCards = useCallback((updates: Positions) => {
        commit({ ...positionsRef.current, ...updates }, updates);
    }, [commit]);

    const currentPositions = useCallback(() => positionsRef.current, []);

    return {
        positions,
        resetPositions,
        arrangeCards,
        rearrangeCards,
        moveCards,
        currentPositions,
    };
}
