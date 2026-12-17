import { claimUniqueKey, type MarkdownTableAlign, type TextRange } from "../../../shared/code-objects";

export type MarkdownAttachment =
    | { type: "mermaid"; key: string; range: TextRange; code: string }
    | { type: "table"; key: string; range: TextRange; columns: string[]; aligns: MarkdownTableAlign[]; rows: string[][] }
    | { type: "image"; key: string; range: TextRange; alt: string; src: string };

export type MarkdownSection = {
    key: string;
    level: number | null;
    title: string;
    titleRange: TextRange;
    text: string;
    range: TextRange;
    attachments: MarkdownAttachment[];
};

export type MarkdownDocument = {
    sections: MarkdownSection[];
    eol: string;
};

type SourceLine = {
    start: number;
    end: number;
    content: string;
};

type AttachmentDraft =
    | { type: "mermaid"; range: TextRange; code: string }
    | { type: "table"; range: TextRange; columns: string[]; aligns: MarkdownTableAlign[]; rows: string[][] }
    | { type: "image"; range: TextRange; alt: string; src: string };

type OpenHeading = {
    level: number;
    title: string;
};

type SectionDraft = {
    level: number | null;
    title: string;
    titleRange: TextRange | null;
    firstLine: number;
    textLines: string[];
    attachments: AttachmentDraft[];
};

export const sectionKeyPrefix = "section:";

const fenceOpenPattern = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/;
const atxHeadingPattern = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*#*$/;
const imageLinePattern = /^ {0,3}!\[((?:[^\\[\]]|\\.)*)\]\(([^()\s]+)\)[ \t]*$/;
const frontMatterOpen = "---";
const frontMatterCloses = new Set(["---", "..."]);
const byteOrderMark = "﻿";

function readLines(text: string): SourceLine[] {
    const lines: SourceLine[] = [];
    let start = text.startsWith(byteOrderMark) ? byteOrderMark.length : 0;

    for (let index = start; index < text.length; index += 1) {
        if (text[index] !== "\n") {
            continue;
        }
        const end = text[index - 1] === "\r" ? index - 1 : index;
        lines.push({ start, end, content: text.slice(start, end) });
        start = index + 1;
    }
    lines.push({ start, end: text.length, content: text.slice(start) });

    return lines;
}

function frontMatterEndLine(lines: SourceLine[]): number {
    if (lines[0].content.trimEnd() !== frontMatterOpen) {
        return 0;
    }

    for (let index = 1; index < lines.length; index += 1) {
        if (frontMatterCloses.has(lines[index].content.trimEnd())) {
            return index + 1;
        }
    }

    return 0;
}

const isBlank = (content: string) => content.trim().length === 0;

function isFenceClose(line: string, markerChar: string, markerLength: number): boolean {
    const trimmed = line.replace(/^ {0,3}/, "");
    if (!trimmed.startsWith(markerChar.repeat(markerLength))) {
        return false;
    }

    let index = 0;
    while (index < trimmed.length && trimmed[index] === markerChar) {
        index += 1;
    }
    return trimmed.slice(index).trim().length === 0;
}

// 셀 안의 |는 앞 백슬래시가 늘 2n+1개다. 쓸 때 두 배로 쓴 n개로 되돌린다.
function unescapedPipeRunOf(run: string): string {
    if (!run.endsWith("|")) {
        return run;
    }
    return `${"\\".repeat(Math.floor((run.length - 1) / 2))}|`;
}

function unescapeTableCell(value: string): string {
    return value
        .trim()
        .replace(/\\+\|?/g, unescapedPipeRunOf)
        .replace(/<br\s*\/?>/gi, "\n");
}

function splitPipeRow(line: string): string[] | null {
    if (!line.includes("|")) {
        return null;
    }

    const trimmed = line.trim();
    if (!trimmed) {
        return null;
    }

    const cells: string[] = [];
    let current = "";
    let escaped = false;

    for (let index = 0; index < trimmed.length; index += 1) {
        const char = trimmed[index];
        if (escaped) {
            current += `\\${char}`;
            escaped = false;
            continue;
        }
        if (char === "\\") {
            escaped = true;
            continue;
        }
        if (char === "|") {
            cells.push(current);
            current = "";
            continue;
        }
        current += char;
    }
    if (escaped) {
        current += "\\";
    }
    cells.push(current);

    if (trimmed.startsWith("|")) {
        cells.shift();
    }
    if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) {
        cells.pop();
    }
    return cells.length > 0 ? cells : null;
}

const isSeparatorCell = (cell: string) => /^:?-{3,}:?$/.test(cell.trim());

function separatorCellsOf(line: string, expectedColumns: number): string[] | null {
    const cells = splitPipeRow(line);
    if (!cells || cells.length !== expectedColumns || !cells.every(isSeparatorCell)) {
        return null;
    }
    return cells;
}

function alignOf(cell: string): MarkdownTableAlign {
    const trimmed = cell.trim();
    const left = trimmed.startsWith(":");
    const right = trimmed.endsWith(":");

    if (left && right) {
        return "center";
    }
    if (right) {
        return "right";
    }
    return left ? "left" : null;
}

export function parseMarkdownDocument(text: string): MarkdownDocument {
    const lines = readLines(text);
    const bodyStart = frontMatterEndLine(lines);
    const drafts: SectionDraft[] = [];
    const lineAt = (index: number) => (index >= bodyStart ? lines[index]?.content : undefined);
    const isBlockBoundary = (content: string | undefined) => {
        return content === undefined || isBlank(content) || atxHeadingPattern.test(content);
    };

    let current: SectionDraft = {
        level: null,
        title: "",
        titleRange: null,
        firstLine: bodyStart,
        textLines: [],
        attachments: [],
    };

    const flushSection = () => {
        if (current.textLines.join("\n").trim().length > 0 || current.attachments.length > 0) {
            drafts.push(current);
        }
    };

    const rangeOfLines = (first: number, last: number): TextRange => ({
        start: lines[first].start,
        end: lines[last].end,
    });

    let index = bodyStart;
    while (index < lines.length) {
        const line = lines[index].content;

        const openFence = fenceOpenPattern.exec(line);
        if (openFence) {
            const marker = openFence[1];
            const language = openFence[2].trim().split(/\s+/)[0]?.toLowerCase() ?? "";
            const blockBody: string[] = [];
            let cursor = index + 1;
            let closed = false;

            while (cursor < lines.length) {
                if (isFenceClose(lines[cursor].content, marker[0], marker.length)) {
                    closed = true;
                    break;
                }
                blockBody.push(lines[cursor].content);
                cursor += 1;
            }

            const code = blockBody.join("\n").trim();
            if (language === "mermaid" && closed && code.length > 0) {
                current.attachments.push({ type: "mermaid", range: rangeOfLines(index, cursor), code });
                index = cursor + 1;
                continue;
            }

            const end = closed ? cursor : lines.length - 1;
            for (let copy = index; copy <= end; copy += 1) {
                current.textLines.push(lines[copy].content);
            }
            index = end + 1;
            continue;
        }

        const heading = atxHeadingPattern.exec(line);
        if (heading) {
            flushSection();
            const title = (heading[2] ?? "").trim();
            const hashesEnd = line.indexOf(heading[1]) + heading[1].length;
            const titleStart = title ? line.indexOf(title, hashesEnd) : hashesEnd;
            current = {
                level: heading[1].length,
                title,
                titleRange: {
                    start: lines[index].start + titleStart,
                    end: lines[index].start + titleStart + title.length,
                },
                firstLine: index,
                textLines: [line],
                attachments: [],
            };
            index += 1;
            continue;
        }

        if (index + 1 < lines.length) {
            const headerCells = splitPipeRow(line);
            const separatorCells = headerCells ? separatorCellsOf(lines[index + 1].content, headerCells.length) : null;
            if (headerCells && separatorCells) {
                const rows: string[][] = [];
                let cursor = index + 2;

                while (cursor < lines.length) {
                    const candidate = lines[cursor].content;
                    const cells = splitPipeRow(candidate);
                    if (isBlank(candidate) || fenceOpenPattern.test(candidate) || atxHeadingPattern.test(candidate) || !cells) {
                        break;
                    }
                    rows.push(headerCells.map((_, column) => unescapeTableCell(cells[column] ?? "")));
                    cursor += 1;
                }

                current.attachments.push({
                    type: "table",
                    range: rangeOfLines(index, cursor - 1),
                    columns: headerCells.map(unescapeTableCell),
                    aligns: separatorCells.map(alignOf),
                    rows,
                });
                index = cursor;
                continue;
            }
        }

        const image = imageLinePattern.exec(line);
        if (image && isBlockBoundary(lineAt(index - 1)) && isBlockBoundary(lineAt(index + 1))) {
            current.attachments.push({
                type: "image",
                range: rangeOfLines(index, index),
                alt: image[1].replace(/\\([\\[\]])/g, "$1"),
                src: image[2],
            });
            index += 1;
            continue;
        }

        current.textLines.push(line);
        index += 1;
    }
    flushSection();

    return {
        sections: sectionsOf(drafts, lines),
        eol: text.includes("\r\n") ? "\r\n" : "\n",
    };
}

function memoKeyBaseOf(draft: SectionDraft, openHeadings: OpenHeading[]): string {
    if (draft.level === null) {
        return sectionKeyPrefix;
    }

    while (openHeadings.length > 0 && openHeadings[openHeadings.length - 1].level >= draft.level) {
        openHeadings.pop();
    }
    openHeadings.push({ level: draft.level, title: draft.title });

    return `${sectionKeyPrefix}${openHeadings.map((heading) => heading.title).join("/")}`;
}

function sectionsOf(drafts: SectionDraft[], lines: SourceLine[]): MarkdownSection[] {
    const usedKeys = new Set<string>();
    const openHeadings: OpenHeading[] = [];

    return drafts.map((draft, draftIndex) => {
        const endLine = drafts[draftIndex + 1]?.firstLine ?? lines.length;
        let firstLine = draft.firstLine;
        let lastLine = endLine - 1;

        while (firstLine < lastLine && isBlank(lines[firstLine].content)) {
            firstLine += 1;
        }
        while (lastLine > firstLine && isBlank(lines[lastLine].content)) {
            lastLine -= 1;
        }

        const key = claimUniqueKey(memoKeyBaseOf(draft, openHeadings), usedKeys);
        const counts = new Map<string, number>();

        return {
            key,
            level: draft.level,
            title: draft.title,
            titleRange: draft.titleRange ?? { start: lines[firstLine].start, end: lines[firstLine].end },
            text: draft.textLines.join("\n").trim(),
            range: { start: lines[firstLine].start, end: lines[lastLine].end },
            attachments: draft.attachments.map((attachment) => {
                const count = (counts.get(attachment.type) ?? 0) + 1;
                counts.set(attachment.type, count);
                return { ...attachment, key: claimUniqueKey(`${key}/${attachment.type}#${count}`, usedKeys) };
            }),
        };
    });
}
