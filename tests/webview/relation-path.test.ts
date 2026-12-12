import { describe, expect, it } from "vitest";
import { getRelationPath } from "../../src/webview/features/board/relation-path";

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
