import type { CodeObject } from "../../../shared/code-objects";

export type SectionRow = {
    key: string;
    title: string;
    level: number | null;
};

const markdownSymbolPattern = /[#>*_`~[\]()!|-]+/g;
const maxPreviewLength = 80;

function previewOf(text: string): string {
    const line = text.split("\n").find((candidate) => candidate.trim().length > 0) ?? "";
    return line.replace(markdownSymbolPattern, " ").replace(/\s+/g, " ").trim().slice(0, maxPreviewLength);
}

export function sectionRowsOf(objects: CodeObject[]): SectionRow[] {
    return objects.flatMap((object) => {
        if (object.markdown?.type !== "memo") {
            return [];
        }
        return [{
            key: object.key,
            title: object.name || previewOf(object.markdown.text),
            level: object.markdown.level,
        }];
    });
}

export function firstMovableIndex(rows: SectionRow[]): number {
    return rows[0]?.level === null ? 1 : 0;
}

export function sectionBlockEnd(rows: SectionRow[], index: number): number {
    const level = rows[index]?.level ?? null;
    let end = index + 1;

    if (level === null) {
        return end;
    }
    while (end < rows.length && (rows[end].level ?? 0) > level) {
        end += 1;
    }
    return end;
}

export function moveSectionBlock(rows: SectionRow[], fromIndex: number, dropIndex: number): SectionRow[] {
    const blockEnd = sectionBlockEnd(rows, fromIndex);
    const block = rows.slice(fromIndex, blockEnd);
    const rest = [...rows.slice(0, fromIndex), ...rows.slice(blockEnd)];

    return [...rest.slice(0, dropIndex), ...block, ...rest.slice(dropIndex)];
}
