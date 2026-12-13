import type { MarkdownContent } from "./code-objects";

export type FixedCardSize = {
    width: number;
    height: number;
};

export type TableFit = FixedCardSize & {
    columnWidths: number[];
    rowHeights: (number | null)[];
};

type TableContent = Extract<MarkdownContent, { type: "table" }>;

export const memoWidth = 400;
const minMemoHeight = 200;
const maxMemoHeight = 1200;
export const mermaidSize: FixedCardSize = { width: 480, height: 360 };
export const imageSize: FixedCardSize = { width: 400, height: 300 };
const memoMinSize: FixedCardSize = { width: 45, height: 45 };
export const mermaidMinSize: FixedCardSize = { width: 180, height: 180 };
const imageMinSize: FixedCardSize = { width: 48, height: 48 };

const atxHeadingPattern = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*#*$/;
const wideCharacterPattern = /[ᄀ-ᇿ⺀-꓏가-힣豈-﫿︰-﹏＀-｠]/;
const headingHeightScale: Record<number, number> = { 1: 2, 2: 1.7, 3: 1.4, 4: 1.2, 5: 1.1, 6: 1 };

// 표 카드 치수. Meldrift table-fit.ts·table-layout.ts, @meldrift/table-engine의 CSS 값과 같아야 한다.
const minTableCardWidth = 360;
const tableSelectAndBorderWidth = 42;
const tableColumnMinWidth = 80;
const tableMinCardHeight = 128;
const tableChromeHeight = 94;
const tableRowMinHeight = 37;

// 내용에 맞출 때 쓰는 값. 셀 글자는 14px, 줄 높이는 20px이다.
const tableColumnMaxWidth = 280;
const tableLineHeight = 20;
const tableCellTextMinHeight = 28;
const tableCellHorizontalSpace = 17;
const tableCellVerticalSpace = 9;
// 열 이름은 줄바꿈하지 않으므로 이름 옆 이동 손잡이·삭제 버튼 자리까지 넣어 다 보이게 한다.
const tableHeaderHorizontalSpace = 44;
const tableTextSafetyWidth = 4;

// 14px 글자 폭. 실제보다 넓게 잡아 내용이 잘리지 않게 한다(Meldrift table-fit.ts와 같은 값).
const wideCharacterWidth = 14;
const upperCharacterWidth = 9;
const narrowCharacterWidth = 7;
const spaceCharacterWidth = 4;
const upperCharacterPattern = /[A-Z0-9]/;
const markdownLinkPattern = /!?\[([^\]]*)\]\([^)]*\)/g;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function visualUnits(text: string): number {
    let total = 0;
    for (const char of text) {
        total += wideCharacterPattern.test(char) ? 2 : 1;
    }
    return total;
}

export function estimateMemoHeight(markdown: string): number {
    if (!markdown.trim()) {
        return minMemoHeight;
    }

    const unitsPerLine = 46;
    let estimatedLines = 0;
    let blockTransitions = 0;

    for (const rawLine of markdown.split("\n")) {
        const line = rawLine.trim();
        if (!line) {
            blockTransitions += 1;
            continue;
        }

        const heading = atxHeadingPattern.exec(line);
        if (heading) {
            const scale = headingHeightScale[heading[1].length] ?? 1;
            const body = (heading[2] ?? "").trim();
            estimatedLines += Math.max(1, Math.ceil(visualUnits(body) / Math.max(8, unitsPerLine / scale))) * scale;
            blockTransitions += 1;
            continue;
        }

        estimatedLines += Math.max(1, Math.ceil(visualUnits(line) / (unitsPerLine - 4)));
    }

    const estimated = 40 + estimatedLines * 28 + blockTransitions * 12;
    return clamp(Math.round(estimated), minMemoHeight, maxMemoHeight);
}

function characterWidthOf(char: string): number {
    if (char === " ") {
        return spaceCharacterWidth;
    }
    if (wideCharacterPattern.test(char)) {
        return wideCharacterWidth;
    }
    if (upperCharacterPattern.test(char)) {
        return upperCharacterWidth;
    }
    return narrowCharacterWidth;
}

function textWidthOf(text: string): number {
    let width = 0;
    for (const char of text) {
        width += characterWidthOf(char);
    }
    return width;
}

const visibleLinesOf = (text: string) => text.replace(markdownLinkPattern, "$1").split("\n");

function countWrappedLines(line: string, textWidth: number): number {
    let lines = 1;
    let lineWidth = 0;

    for (const word of line.split(" ")) {
        const wordWidth = textWidthOf(word);
        const gap = lineWidth > 0 ? spaceCharacterWidth : 0;
        if (lineWidth + gap + wordWidth <= textWidth) {
            lineWidth += gap + wordWidth;
            continue;
        }
        if (lineWidth > 0) {
            lines += 1;
            lineWidth = 0;
        }
        for (const char of word) {
            const width = characterWidthOf(char);
            if (lineWidth + width > textWidth) {
                lines += 1;
                lineWidth = 0;
            }
            lineWidth += width;
        }
    }

    return lines;
}

function columnWidthOf(name: string, cells: string[]): number {
    const headerWidth = textWidthOf(name.replace(/\n/g, " ")) + tableHeaderHorizontalSpace;
    const cellWidth = Math.max(0, ...cells.flatMap((cell) => visibleLinesOf(cell).map(textWidthOf))) +
        tableCellHorizontalSpace +
        tableTextSafetyWidth;
    const width = Math.max(headerWidth, Math.min(cellWidth, tableColumnMaxWidth));
    return Math.ceil(Math.max(width, tableColumnMinWidth));
}

function rowHeightOf(cells: string[], columnWidths: number[]): number {
    const lineCount = Math.max(1, ...columnWidths.map((columnWidth, column) => {
        const textWidth = columnWidth - tableCellHorizontalSpace - tableTextSafetyWidth;
        return visibleLinesOf(cells[column] ?? "").reduce((count, line) => count + countWrappedLines(line, textWidth), 0);
    }));
    return tableCellVerticalSpace + Math.max(tableCellTextMinHeight, lineCount * tableLineHeight);
}

// Meldrift getTableCardMinWidth·getTableCardMinHeight: 모든 열이 최소 폭으로, 모든 행이 보이는 크기.
function tableMinSizeOf(columnCount: number, rowHeights: (number | null)[]): FixedCardSize {
    const rowsHeight = rowHeights.reduce<number>((sum, height) => sum + Math.max(height ?? tableRowMinHeight, tableRowMinHeight), 0);
    return {
        width: Math.max(minTableCardWidth, tableSelectAndBorderWidth + columnCount * tableColumnMinWidth),
        height: Math.max(tableMinCardHeight, tableChromeHeight + rowsHeight),
    };
}

// Meldrift fitTableToContent와 같다. 한 줄짜리 행은 높이를 넣지 않는다(null).
export function fitTable(table: TableContent): TableFit {
    const columnWidths = table.columns.map((name, column) => {
        return columnWidthOf(name, table.rows.map((row) => row[column] ?? ""));
    });
    const rowHeights = table.rows.map((row) => {
        const height = rowHeightOf(row, columnWidths);
        return height > tableRowMinHeight ? height : null;
    });
    const minSize = tableMinSizeOf(table.columns.length, rowHeights);

    return {
        columnWidths,
        rowHeights,
        width: Math.max(minSize.width, tableSelectAndBorderWidth + columnWidths.reduce((sum, width) => sum + width, 0)),
        height: minSize.height,
    };
}

export function markdownMinSizeOf(content: MarkdownContent): FixedCardSize {
    if (content.type === "memo") {
        return memoMinSize;
    }
    if (content.type === "mermaid") {
        return mermaidMinSize;
    }
    if (content.type === "image") {
        return imageMinSize;
    }

    return tableMinSizeOf(content.columns.length, fitTable(content).rowHeights);
}

export function markdownCardSizeOf(content: MarkdownContent, resized: FixedCardSize | null): FixedCardSize {
    if (resized) {
        const minSize = markdownMinSizeOf(content);
        return {
            width: Math.max(resized.width, minSize.width),
            height: Math.max(resized.height, minSize.height),
        };
    }

    if (content.type === "memo") {
        return { width: memoWidth, height: estimateMemoHeight(content.text) };
    }
    if (content.type === "mermaid") {
        return mermaidSize;
    }
    if (content.type === "image") {
        return imageSize;
    }

    const fit = fitTable(content);
    return { width: fit.width, height: fit.height };
}
