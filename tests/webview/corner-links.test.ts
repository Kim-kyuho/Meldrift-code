import { describe, expect, it } from "vitest";
import { extractMarkdownObjects, resolveMarkdownRelations } from "../../src/extension/languages/markdown/markdown-objects";
import { layoutCardsOf, type CardPosition } from "../../src/shared/canvas-layout";
import { attachTargetOf } from "../../src/webview/features/markdown/corner-links";

const text = "# A\n\nText.\n\n![x](x.png)\n\n# B\n\nText.\n";
const objects = extractMarkdownObjects(text);
const relations = resolveMarkdownRelations(text);
const cards = layoutCardsOf({ objects, exports: [], relations }, []);
const imageKey = "section:A/image#1";

const targetAt = (memoB: CardPosition, image: CardPosition) => {
    const positions = { "section:A": { x: 0, y: 0 }, "section:B": memoB, [imageKey]: image };
    return attachTargetOf(cards, positions, relations, imageKey);
};

describe("attachTargetOf", () => {
    it("keeps an attachment dropped near a corner of its own memo", () => {
        expect(targetAt({ x: 1000, y: 0 }, { x: 424, y: 0 })).toBeNull();
    });

    it("moves an attachment dropped within 75px of another memo corner", () => {
        expect(targetAt({ x: 1000, y: 0 }, { x: 576, y: 0 })).toBe("section:B");
        expect(targetAt({ x: 1000, y: 0 }, { x: 1474, y: 0 })).toBe("section:B");
        expect(targetAt({ x: 1000, y: 0 }, { x: 1475, y: 0 })).toBe("section:B");
        expect(targetAt({ x: 1000, y: 0 }, { x: 1476, y: 0 })).toBeNull();
    });

    it("keeps an attachment dropped away from every corner", () => {
        expect(targetAt({ x: 1000, y: 0 }, { x: 3000, y: 3000 })).toBeNull();
    });

    it("prefers its own memo when the corners of two memos reach the card", () => {
        expect(targetAt({ x: 500, y: 0 }, { x: 420, y: 0 })).toBeNull();
    });
});
