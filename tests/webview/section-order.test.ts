import { describe, expect, it } from "vitest";
import {
    firstMovableIndex,
    moveSectionBlock,
    sectionBlockEnd,
    type SectionRow,
} from "../../src/webview/features/markdown/section-order";

const rows: SectionRow[] = [
    { key: "intro", title: "Intro", level: null },
    { key: "A", title: "A", level: 1 },
    { key: "A1", title: "A1", level: 2 },
    { key: "A1a", title: "A1a", level: 3 },
    { key: "A2", title: "A2", level: 2 },
    { key: "B", title: "B", level: 1 },
];

const keysOf = (list: SectionRow[]) => list.map((row) => row.key);

describe("section order", () => {
    it("treats a section and its deeper sections as one block", () => {
        expect(sectionBlockEnd(rows, 1)).toBe(5);
        expect(sectionBlockEnd(rows, 2)).toBe(4);
        expect(sectionBlockEnd(rows, 4)).toBe(5);
        expect(sectionBlockEnd(rows, 0)).toBe(1);
    });

    it("moves a block to an index of the remaining rows", () => {
        expect(keysOf(moveSectionBlock(rows, 1, 2))).toEqual(["intro", "B", "A", "A1", "A1a", "A2"]);
        expect(keysOf(moveSectionBlock(rows, 2, 3))).toEqual(["intro", "A", "A2", "A1", "A1a", "B"]);
        expect(keysOf(moveSectionBlock(rows, 1, 1))).toEqual(keysOf(rows));
    });

    it("keeps the text before the first heading at the top", () => {
        expect(firstMovableIndex(rows)).toBe(1);
        expect(firstMovableIndex(rows.slice(1))).toBe(0);
    });
});
