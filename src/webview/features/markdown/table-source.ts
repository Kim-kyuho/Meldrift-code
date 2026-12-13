import type { TableSource } from "@meldrift/table-engine";
import type { MarkdownContent, MarkdownTableAlign } from "../../../shared/code-objects";
import { fitTable } from "../../../shared/markdown-card-size";

export type TableContent = Extract<MarkdownContent, { type: "table" }>;

export type MarkdownTableSource = {
    source: TableSource;
    aligns: Map<string, MarkdownTableAlign>;
};

// 열 너비·행 높이는 마크다운에 없으므로 Meldrift fitTableToContent로 내용에 맞춘다.
// 정렬은 엔진이 모르므로 열 id별로 따로 둔다.
export function tableSourceOf(table: TableContent): MarkdownTableSource {
    const fit = fitTable(table);
    const columns = table.columns.map((name, column) => ({
        id: `column-${column + 1}`,
        name,
        width: fit.columnWidths[column],
    }));
    const rows = table.rows.map((cells, row) => {
        const height = fit.rowHeights[row];
        const values = Object.fromEntries(columns.map((column, index) => [column.id, cells[index] ?? ""]));
        return height === null ? { id: `row-${row + 1}`, cells: values } : { id: `row-${row + 1}`, cells: values, height };
    });

    return {
        source: { columns, rows },
        aligns: new Map(columns.map((column, index) => [column.id, table.aligns[index] ?? null])),
    };
}

export function tableContentOf(source: TableSource, aligns: Map<string, MarkdownTableAlign>): TableContent {
    return {
        type: "table",
        columns: source.columns.map((column) => column.name),
        aligns: source.columns.map((column) => aligns.get(column.id) ?? null),
        rows: source.rows.map((row) => source.columns.map((column) => row.cells[column.id] ?? "")),
    };
}
