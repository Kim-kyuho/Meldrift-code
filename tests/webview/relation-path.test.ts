import { describe, expect, it } from "vitest";
import { getCornerLinkPath, getRelationPath } from "../../src/webview/features/board/relation-path";

const left = { x: 0, y: 0, width: 100, height: 32 };

describe("getRelationPath", () => {
    it("joins facing sides with an orthogonal path", () => {
        const right = { x: 300, y: 200, width: 80, height: 32 };

        expect(getRelationPath(left, right)).toEqual([
            { x: 100, y: 16 },
            { x: 200, y: 16 },
            { x: 200, y: 216 },
            { x: 300, y: 216 },
        ]);
    });

    it("uses top and bottom sides for stacked cards", () => {
        const below = { x: 10, y: 200, width: 80, height: 32 };

        expect(getRelationPath(left, below)).toEqual([
            { x: 50, y: 32 },
            { x: 50, y: 116 },
            { x: 50, y: 116 },
            { x: 50, y: 200 },
        ]);
    });
});

describe("getCornerLinkPath", () => {
    const memo = { x: 0, y: 0, width: 400, height: 200 };

    it("leaves the nearest memo corner and enters the facing side of the card", () => {
        expect(getCornerLinkPath(memo, { x: 424, y: 0, width: 300, height: 100 })).toEqual([
            { x: 400, y: 0 },
            { x: 412, y: 0 },
            { x: 412, y: 50 },
            { x: 424, y: 50 },
        ]);
        expect(getCornerLinkPath(memo, { x: 424, y: 299, width: 300, height: 100 })).toEqual([
            { x: 400, y: 200 },
            { x: 412, y: 200 },
            { x: 412, y: 349 },
            { x: 424, y: 349 },
        ]);
    });

    it("does not draw a line to a card on the memo", () => {
        expect(getCornerLinkPath(memo, { x: 300, y: 150, width: 200, height: 100 })).toBeNull();
    });
});
