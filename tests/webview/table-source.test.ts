import { describe, expect, it } from "vitest";
import { tableContentOf, tableSourceOf, type TableContent } from "../../src/webview/features/markdown/table-source";

const table: TableContent = {
    type: "table",
    columns: ["Name", "Value"],
    aligns: ["left", "right"],
    rows: [["a", "1"], ["b", "x".repeat(200)]],
};

describe("table source", () => {
    it("fits the engine table to the cells and reads it back as the same table", () => {
        const { source, aligns } = tableSourceOf(table);

        expect(source.columns.map((column) => column.width)).toEqual([80, 280]);
        expect(source.rows[0].height).toBeUndefined();
        expect(source.rows[1].height).toBeGreaterThan(37);
        expect(tableContentOf(source, aligns)).toEqual(table);
    });

    it("keeps alignments with their columns and gives new columns none", () => {
        const { source, aligns } = tableSourceOf(table);
        const edited = {
            columns: [source.columns[1], { id: "added", name: "New" }, source.columns[0]],
            rows: [{ id: "row-1", cells: { "column-1": "a", "column-2": "1", added: "z" } }],
        };

        expect(tableContentOf(edited, aligns)).toEqual({
            type: "table",
            columns: ["Value", "New", "Name"],
            aligns: ["right", null, "left"],
            rows: [["1", "z", "a"]],
        });
    });
});
