import {
    cardRectOf,
    cornerLinkRadius,
    isMarkdownAttachmentKind,
    type CardPosition,
    type CardRect,
    type LayoutCard,
} from "../../../shared/canvas-layout";
import type { CodeRelation } from "../../../shared/code-objects";
import type { Point } from "../board/relation-path";

export type NearestCorner = {
    corner: Point;
    distance: number;
};

// Meldrift cards.ts와 같은 모서리 순서(좌상·우상·좌하·우하).
function memoCornersOf(memo: CardRect): Point[] {
    return [
        { x: memo.x, y: memo.y },
        { x: memo.x + memo.width, y: memo.y },
        { x: memo.x, y: memo.y + memo.height },
        { x: memo.x + memo.width, y: memo.y + memo.height },
    ];
}

// Meldrift isCardWithinCornerRadius의 거리: 모서리와 카드 사각형 사이의 최단 거리.
function cornerDistanceOf(card: CardRect, corner: Point): number {
    const dx = Math.max(0, card.x - corner.x, corner.x - (card.x + card.width));
    const dy = Math.max(0, card.y - corner.y, corner.y - (card.y + card.height));
    return Math.hypot(dx, dy);
}

export function nearestCornerOf(memo: CardRect, card: CardRect): NearestCorner {
    let nearest: NearestCorner | null = null;

    for (const corner of memoCornersOf(memo)) {
        const distance = cornerDistanceOf(card, corner);
        if (!nearest || distance < nearest.distance) {
            nearest = { corner, distance };
        }
    }

    return nearest!;
}

export function attachTargetOf(
    cards: LayoutCard[],
    positions: Record<string, CardPosition>,
    relations: CodeRelation[],
    key: string,
): string | null {
    const card = cards.find((candidate) => candidate.key === key);
    const position = positions[key];
    if (!card || !position || !isMarkdownAttachmentKind(card.kind)) {
        return null;
    }

    const cardRect = cardRectOf(card, position);
    const ownerKey = relations.find((relation) => relation.kind === "attach" && relation.to === key)?.from ?? null;
    let target: { key: string; distance: number } | null = null;

    for (const memo of cards) {
        const memoPosition = positions[memo.key];
        if (memo.kind !== "memo" || !memoPosition) {
            continue;
        }

        const { distance } = nearestCornerOf(cardRectOf(memo, memoPosition), cardRect);
        if (distance > cornerLinkRadius) {
            continue;
        }
        if (memo.key === ownerKey) {
            return null;
        }
        if (!target || distance < target.distance) {
            target = { key: memo.key, distance };
        }
    }

    return target?.key ?? null;
}
