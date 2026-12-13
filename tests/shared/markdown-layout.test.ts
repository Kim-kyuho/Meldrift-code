import { describe, expect, it } from "vitest";
import { extractMarkdownObjects, resolveMarkdownRelations } from "../../src/extension/languages/markdown/markdown-objects";
import {
    cardRectOf,
    carryOverPositions,
    cornerLinkRadius,
    layoutCardsOf,
    placeMissingCards,
    type CardRect,
} from "../../src/shared/canvas-layout";
import type { CodeModel } from "../../src/shared/code-objects";
import { estimateMemoHeight, fitTable, memoWidth, mermaidSize } from "../../src/shared/markdown-card-size";

const source = `# A

Text.

| Name | Value |
| --- | --- |
| a | 1 |

\`\`\`mermaid
flowchart TD
    A --> B
\`\`\`

# B

More text.

# C

# D
`;

const modelOf = (text: string): CodeModel => ({
    objects: extractMarkdownObjects(text),
    exports: [],
    relations: resolveMarkdownRelations(text),
});

const overlaps = (left: CardRect, right: CardRect) => {
    return left.x < right.x + right.width && right.x < left.x + left.width &&
        left.y < right.y + right.height && right.y < left.y + left.height;
};

describe("markdown layout", () => {
    it("sizes markdown cards like Meldrift", () => {
        const cards = layoutCardsOf(modelOf(source), []);
        const memo = cards.find((card) => card.key === "section:A")!;
        const mermaid = cards.find((card) => card.kind === "mermaid")!;

        expect(memo.size).toEqual({ width: memoWidth, height: estimateMemoHeight("# A\n\nText.") });
        expect(mermaid.size).toEqual(mermaidSize);
        expect(estimateMemoHeight("")).toBe(200);
        expect(estimateMemoHeight("line\n".repeat(200))).toBe(1200);
    });

    it("uses resized cards but keeps every table cell visible", () => {
        const sizes = {
            "section:A": { width: 120, height: 90 },
            "section:A/mermaid#1": { width: 20, height: 20 },
            "section:A/table#1": { width: 10, height: 900 },
        };
        const cards = layoutCardsOf(modelOf(source), [], sizes);
        const sizeOf = (key: string) => cards.find((card) => card.key === key)!.size;

        expect(sizeOf("section:A")).toEqual({ width: 120, height: 90 });
        expect(sizeOf("section:A/mermaid#1")).toEqual({ width: 180, height: 180 });
        expect(sizeOf("section:A/table#1")).toEqual({ width: 360, height: 900 });
    });

    it("places attachments at the corners of their memo and memos in reading order", () => {
        const cards = layoutCardsOf(modelOf(source), []);
        const positions = placeMissingCards(cards, {});
        const rects = new Map(cards.map((card) => [card.key, cardRectOf(card, positions[card.key])]));
        const memoA = rects.get("section:A")!;
        const table = rects.get("section:A/table#1")!;
        const mermaid = rects.get("section:A/mermaid#1")!;
        const memoB = rects.get("section:B")!;

        expect(table.x).toBe(memoA.x + memoA.width + 24);
        expect(table.y).toBe(memoA.y);
        expect(mermaid.x).toBe(table.x);
        expect(mermaid.y).toBe(Math.max(memoA.y + memoA.height, table.y + table.height + cornerLinkRadius + 24));
        expect(memoB.x).toBeGreaterThan(Math.max(table.x + table.width, mermaid.x + mermaid.width));

        const all = [...rects.values()];
        for (const [index, rect] of all.entries()) {
            for (const other of all.slice(index + 1)) {
                expect(overlaps(rect, other)).toBe(false);
            }
        }
    });

    it("fits table columns to their text like Meldrift", () => {
        const fit = fitTable({
            type: "table",
            columns: ["Name", "A long column name"],
            aligns: [null, null],
            rows: [["a", "x".repeat(200)], ["b", "1"]],
        });

        expect(fit.columnWidths).toEqual([80, 280]);
        expect(fit.rowHeights[0]).toBeGreaterThan(37);
        expect(fit.rowHeights[1]).toBeNull();
        expect(fit.width).toBe(42 + 80 + 280);
        expect(fit.height).toBe(94 + fit.rowHeights[0]! + 37);
    });

    it("uses the Meldrift corner of each attachment count", () => {
        const text = ["# A", "", "Text.", "", "![1](1.png)", "", "![2](2.png)", "", "![3](3.png)", "", "![4](4.png)", ""].join("\n");
        const cards = layoutCardsOf(modelOf(text), []);
        const positions = placeMissingCards(cards, {});
        const rectOf = (key: string) => cardRectOf(cards.find((card) => card.key === key)!, positions[key]);
        const memo = rectOf("section:A");
        const [topLeft, topRight, bottomLeft, bottomRight] = [1, 2, 3, 4].map((index) => rectOf(`section:A/image#${index}`));

        expect(topLeft.x + topLeft.width + 24).toBe(memo.x);
        expect(topLeft.y).toBe(memo.y);
        expect(topRight.x).toBe(memo.x + memo.width + 24);
        expect(bottomLeft.x).toBe(topLeft.x);
        expect(bottomRight.x).toBe(topRight.x);
        expect(bottomLeft.y).toBe(bottomRight.y);
        expect(bottomRight.y).toBe(memo.y + Math.max(memo.height, topRight.height + cornerLinkRadius + 24));
    });

    it("puts a new attachment at a free corner of its memo", () => {
        const before = "# A\n\nText.\n\n![1](1.png)\n";
        const after = "# A\n\nText.\n\n![1](1.png)\n\n![2](2.png)\n";
        const positions = placeMissingCards(layoutCardsOf(modelOf(before), []), {});
        const cards = layoutCardsOf(modelOf(after), []);
        const added = placeMissingCards(cards, positions);
        const memo = cardRectOf(cards[0], positions["section:A"]);
        const first = cardRectOf(cards[1], positions["section:A/image#1"]);

        expect(added["section:A/image#2"]).toEqual({
            x: memo.x + memo.width + 24,
            y: Math.max(memo.y + memo.height, first.y + first.height + cornerLinkRadius + 24),
        });
    });
});

describe("markdown position carry-over", () => {
    const withText = (text: string) => ({ text, model: modelOf(text) });

    it("keeps each card in place when an earlier attachment is deleted", () => {
        const previous = withText("# A\n\n![1](1.png)\n\n![2](2.png)\n\n![3](3.png)\n");
        const next = withText("# A\n\n![2](2.png)\n\n![3](3.png)\n");
        const positions = {
            "section:A": { x: 0, y: 0 },
            "section:A/image#1": { x: 10, y: 10 },
            "section:A/image#2": { x: 20, y: 20 },
            "section:A/image#3": { x: 30, y: 30 },
        };
        const carried = carryOverPositions(previous, next, positions);

        expect(carried.positions).toEqual({
            "section:A/image#1": { x: 20, y: 20 },
            "section:A/image#2": { x: 30, y: 30 },
        });
        expect(carried.renamed).toEqual({
            "section:A/image#2": "section:A/image#1",
            "section:A/image#3": "section:A/image#2",
        });
        expect(carried.cleared).toEqual([]);
    });

    it("moves the old place to the next card when an attachment is inserted before it", () => {
        const previous = withText("# A\n\n![1](1.png)\n\n![2](2.png)\n");
        const next = withText("# A\n\n![1](1.png)\n\n![new](new.png)\n\n![2](2.png)\n");
        const positions = {
            "section:A": { x: 0, y: 0 },
            "section:A/image#1": { x: 10, y: 10 },
            "section:A/image#2": { x: 20, y: 20 },
        };
        const carried = carryOverPositions(previous, next, positions);

        expect(carried.positions).toEqual({ "section:A/image#3": { x: 20, y: 20 } });
        expect(carried.cleared).toEqual(["section:A/image#2"]);
    });

    it("does not reuse a stale place that another card took", () => {
        const previous = withText("# A\n\n![2](2.png)\n");
        const next = withText("# A\n\n![2](2.png)\n\n![new](new.png)\n");
        const positions = {
            "section:A": { x: 0, y: 0 },
            "section:A/image#1": { x: 20, y: 20 },
            "section:A/image#2": { x: 20, y: 20 },
        };

        expect(carryOverPositions(previous, next, positions).cleared).toEqual(["section:A/image#2"]);
    });

    it("follows an attachment moved to another section", () => {
        const previous = withText("# A\n\n![1](1.png)\n\n![2](2.png)\n\n# B\n");
        const next = withText("# A\n\n![2](2.png)\n\n# B\n\n![1](1.png)\n");
        const positions = {
            "section:A": { x: 0, y: 0 },
            "section:A/image#1": { x: 500, y: 500 },
            "section:A/image#2": { x: 20, y: 20 },
            "section:B": { x: 600, y: 0 },
        };
        const carried = carryOverPositions(previous, next, positions, { "section:A/image#1": "section:B/image#1" });

        expect(carried.positions).toEqual({
            "section:B/image#1": { x: 500, y: 500 },
            "section:A/image#1": { x: 20, y: 20 },
        });
        expect(carried.cleared).toEqual([]);
    });
});
