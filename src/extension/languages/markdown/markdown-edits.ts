import type { AttachmentContent, MarkdownTableAlign, TextRange } from "../../../shared/code-objects";
import { parseMarkdownDocument, type MarkdownAttachment, type MarkdownSection } from "./markdown-sections";

export type TextEdit = {
    range: TextRange;
    text: string;
};

export type TextInsert = {
    edit: TextEdit;
    start: number;
};

export type NewAttachment =
    | { kind: "table" }
    | { kind: "mermaid" }
    | { kind: "image"; alt: string; src: string };

export const newSectionTitle = "New memo";

// Meldrift 새 표·Mermaid 카드와 같은 처음 내용.
const newTableLines = ["| Column 1 | Column 2 |", "| --- | --- |", "|  |  |", "|  |  |"];
const newMermaidLines = ["```mermaid", "flowchart LR", "    A[\"Start\"] --> B[\"Mermaid Card\"]", "```"];

const leadingBlankLinesPattern = /^(?:[ \t]*\r?\n)+/;
const imageAltEscapePattern = /[\\[\]]/g;
const imageSourceEscapePattern = /[ %()<>]/g;
const lineBreakPattern = /\r?\n/g;
const tableCellPipePattern = /\\+\|?|\|/g;

function lineBreakLengthAt(text: string, offset: number): number {
    if (text.startsWith("\r\n", offset)) {
        return 2;
    }
    return text[offset] === "\n" ? 1 : 0;
}

function lineBreakLengthBefore(text: string, offset: number): number {
    if (text[offset - 1] !== "\n") {
        return 0;
    }
    return text[offset - 2] === "\r" ? 2 : 1;
}

function blankLineLengthAt(text: string, offset: number): number {
    let cursor = offset;
    while (text[cursor] === " " || text[cursor] === "\t") {
        cursor += 1;
    }

    const lineBreak = lineBreakLengthAt(text, cursor);
    return lineBreak > 0 ? cursor + lineBreak - offset : 0;
}

function isBlankLineBefore(text: string, offset: number): boolean {
    if (offset === 0) {
        return true;
    }

    const lineEnd = offset - lineBreakLengthBefore(text, offset);
    const lineStart = text.lastIndexOf("\n", lineEnd - 1) + 1;
    return text.slice(lineStart, lineEnd).trim().length === 0;
}

function sectionOfKey(sections: MarkdownSection[], key: string): MarkdownSection | null {
    return sections.find((section) => {
        return section.key === key || section.attachments.some((attachment) => attachment.key === key);
    }) ?? null;
}

function subtreeEndOf(sections: MarkdownSection[], index: number): number {
    const level = sections[index].level;
    let end = index + 1;

    if (level === null) {
        return end;
    }
    while (end < sections.length && (sections[end].level ?? 0) > level) {
        end += 1;
    }
    return end;
}

function topLevelOf(sections: MarkdownSection[]): number {
    const levels = sections.map((section) => section.level).filter((level): level is number => level !== null);
    return levels.length > 0 ? Math.min(...levels) : 1;
}

function appendBlockText(text: string, eol: string, block: string): TextInsert {
    let leading = `${eol}${eol}`;
    if (text.length === 0 || text.endsWith(`${eol}${eol}`)) {
        leading = "";
    } else if (text.endsWith(eol)) {
        leading = eol;
    }
    const trailing = text.length === 0 || text.endsWith(eol) ? eol : "";

    return {
        edit: { range: { start: text.length, end: text.length }, text: `${leading}${block}${trailing}` },
        start: text.length + leading.length,
    };
}

// 이미지 주소는 괄호·공백이 없어야 이미지 줄로 읽히므로 그 글자들만 퍼센트 인코딩한다.
function imageLineOf(alt: string, src: string): string {
    const escapedAlt = alt.replace(imageAltEscapePattern, "\\$&");
    const escapedSource = src.replace(imageSourceEscapePattern, (char) => {
        return `%${char.charCodeAt(0).toString(16).toUpperCase()}`;
    });
    return `![${escapedAlt}](${escapedSource})`;
}

function attachmentLinesOf(attachment: NewAttachment): string[] {
    if (attachment.kind === "table") {
        return newTableLines;
    }
    if (attachment.kind === "mermaid") {
        return newMermaidLines;
    }
    return [imageLineOf(attachment.alt, attachment.src)];
}

function attachmentOfKey(sections: MarkdownSection[], key: string): MarkdownAttachment | null {
    for (const section of sections) {
        const attachment = section.attachments.find((candidate) => candidate.key === key);
        if (attachment) {
            return attachment;
        }
    }
    return null;
}

function tableSeparatorOf(align: MarkdownTableAlign): string {
    if (align === "left") {
        return ":---";
    }
    if (align === "right") {
        return "---:";
    }
    if (align === "center") {
        return ":---:";
    }
    return "---";
}

// GFM은 백슬래시를 둘씩 묶어 읽으므로 | 바로 앞 백슬래시는 두 배로 써야 셀이 갈리지 않는다.
// 이어진 백슬래시를 한 번에 잡아야 백슬래시가 긴 셀에서도 느려지지 않는다.
function escapedPipeRunOf(run: string): string {
    if (!run.endsWith("|")) {
        return run;
    }
    return `${run.slice(0, -1).repeat(2)}\\|`;
}

// Meldrift tableSourceToMarkdown과 같은 모양이다. 셀의 |는 \|, 줄바꿈은 <br>로 쓴다.
function tableLinesOf(columns: string[], aligns: MarkdownTableAlign[], rows: string[][]): string[] {
    const lineOf = (cells: string[]) => {
        const escaped = cells.map((cell) => cell.replace(tableCellPipePattern, escapedPipeRunOf).replace(lineBreakPattern, "<br>"));
        return `| ${escaped.join(" | ")} |`;
    };

    return [
        lineOf(columns),
        `| ${columns.map((_, column) => tableSeparatorOf(aligns[column] ?? null)).join(" | ")} |`,
        ...rows.map((row) => lineOf(columns.map((_, column) => row[column] ?? ""))),
    ];
}

function mermaidBodyRangeOf(text: string, range: TextRange): TextRange {
    const openingEnd = text.indexOf("\n", range.start) + 1;
    const closingStart = text.lastIndexOf("\n", range.end - 1) + 1;
    return { start: openingEnd, end: closingStart };
}

function attachmentInsertEndOf(sections: MarkdownSection[], afterKey: string | null): number | null {
    for (const section of sections) {
        if (section.key === afterKey) {
            return section.range.end;
        }
        const attachment = section.attachments.find((candidate) => candidate.key === afterKey);
        if (attachment) {
            return attachment.range.end;
        }
    }
    return sections.at(-1)?.range.end ?? null;
}

export function editSectionText(text: string, key: string, markdown: string): TextEdit | null {
    const document = parseMarkdownDocument(text);
    const section = document.sections.find((candidate) => candidate.key === key);
    const body = markdown.replace(leadingBlankLinesPattern, "").trimEnd();

    if (!section || body.length === 0) {
        return null;
    }

    const parts = [
        body.replace(/\r?\n/g, document.eol),
        ...section.attachments.map((attachment) => text.slice(attachment.range.start, attachment.range.end)),
    ];
    const next = parts.join(document.eol + document.eol);

    if (next === text.slice(section.range.start, section.range.end)) {
        return null;
    }
    return { range: section.range, text: next };
}

export function editedSectionKeyOf(text: string, edit: TextEdit): string | null {
    const end = edit.range.start + edit.text.length;
    const section = parseMarkdownDocument(text).sections.find((candidate) => {
        return candidate.range.start === edit.range.start && candidate.range.end === end;
    });
    return section?.key ?? null;
}

export function sectionKeyAt(text: string, start: number): string | null {
    return parseMarkdownDocument(text).sections.find((section) => section.range.start === start)?.key ?? null;
}

export function attachmentKeyAt(text: string, start: number): string | null {
    const attachments = parseMarkdownDocument(text).sections.flatMap((section) => section.attachments);
    return attachments.find((attachment) => attachment.range.start === start)?.key ?? null;
}

export function createSectionText(text: string, afterKey: string | null): TextInsert {
    const { sections, eol } = parseMarkdownDocument(text);
    const after = afterKey ? sectionOfKey(sections, afterKey) : null;
    let index = sections.length;
    let level = topLevelOf(sections);

    if (after) {
        index = subtreeEndOf(sections, sections.indexOf(after));
        level = after.level ?? level;
    }

    const heading = `${"#".repeat(level)} ${newSectionTitle}`;

    if (index < sections.length) {
        const start = sections[index].range.start;
        return {
            edit: { range: { start, end: start }, text: `${heading}${eol}${eol}` },
            start,
        };
    }

    return appendBlockText(text, eol, heading);
}

export function createAttachmentText(text: string, afterKey: string | null, attachment: NewAttachment): TextInsert {
    const { sections, eol } = parseMarkdownDocument(text);
    const block = attachmentLinesOf(attachment).join(eol);
    const end = attachmentInsertEndOf(sections, afterKey);

    if (end === null) {
        return appendBlockText(text, eol, block);
    }

    const leading = `${eol}${eol}`;
    return {
        edit: { range: { start: end, end }, text: `${leading}${block}` },
        start: end + leading.length,
    };
}

export function editAttachmentText(text: string, key: string, content: AttachmentContent): TextEdit | null {
    const { sections, eol } = parseMarkdownDocument(text);
    const attachment = attachmentOfKey(sections, key);

    if (!attachment || attachment.type !== content.type) {
        return null;
    }

    let edit: TextEdit;
    if (content.type === "table") {
        if (content.columns.length === 0) {
            return null;
        }
        edit = { range: attachment.range, text: tableLinesOf(content.columns, content.aligns, content.rows).join(eol) };
    } else {
        const code = content.code.replace(lineBreakPattern, eol).trimEnd();
        if (code.trim().length === 0) {
            return null;
        }
        edit = { range: mermaidBodyRangeOf(text, attachment.range), text: `${code}${eol}` };
    }

    if (edit.text === text.slice(edit.range.start, edit.range.end)) {
        return null;
    }
    return edit;
}

export function moveAttachmentText(text: string, key: string, toKey: string): TextInsert | null {
    const { sections, eol } = parseMarkdownDocument(text);
    const target = sections.find((section) => section.key === toKey);
    const attachment = attachmentOfKey(sections, key);
    const removal = deleteObjectText(text, key);

    if (!target || !attachment || !removal || target.attachments.includes(attachment)) {
        return null;
    }

    const insertAt = target.range.end;
    const inserted = `${eol}${eol}${text.slice(attachment.range.start, attachment.range.end)}`;
    const leading = `${eol}${eol}`.length;

    if (insertAt <= removal.range.start) {
        return {
            edit: {
                range: { start: insertAt, end: removal.range.end },
                text: `${inserted}${text.slice(insertAt, removal.range.start)}`,
            },
            start: insertAt + leading,
        };
    }

    const between = text.slice(removal.range.end, insertAt);
    return {
        edit: {
            range: { start: removal.range.start, end: insertAt },
            text: `${between}${inserted}`,
        },
        start: removal.range.start + between.length + leading,
    };
}

export function deleteObjectText(text: string, key: string): TextEdit | null {
    const { sections } = parseMarkdownDocument(text);
    const index = sections.findIndex((section) => section.key === key);

    if (index >= 0) {
        const section = sections[index];
        if (index < sections.length - 1) {
            return { range: { start: section.range.start, end: sections[index + 1].range.start }, text: "" };
        }
        if (index > 0) {
            return { range: { start: sections[index - 1].range.end, end: section.range.end }, text: "" };
        }
        return { range: section.range, text: "" };
    }

    const attachment = sections.flatMap((section) => section.attachments).find((candidate) => candidate.key === key);
    if (!attachment) {
        return null;
    }

    let { start, end } = attachment.range;
    const lineBreak = lineBreakLengthAt(text, end);

    if (lineBreak === 0) {
        start -= lineBreakLengthBefore(text, start);
        return { range: { start, end }, text: "" };
    }

    end += lineBreak;
    if (!isBlankLineBefore(text, start)) {
        return { range: { start, end }, text: "" };
    }
    if (end === text.length && start > 0) {
        const blankLineEnd = start - lineBreakLengthBefore(text, start);
        start = text.lastIndexOf("\n", blankLineEnd - 1) + 1;
        return { range: { start, end }, text: "" };
    }

    end += blankLineLengthAt(text, end);
    return { range: { start, end }, text: "" };
}

export function reorderSectionsText(text: string, keys: string[]): TextEdit | null {
    const { sections } = parseMarkdownDocument(text);
    const sectionByKey = new Map(sections.map((section) => [section.key, section]));

    if (keys.length !== sections.length || new Set(keys).size !== keys.length || !keys.every((key) => sectionByKey.has(key))) {
        return null;
    }
    if (sections[0]?.level === null && keys[0] !== sections[0].key) {
        return null;
    }

    const changed = sections.map((section, index) => section.key !== keys[index]);
    const first = changed.indexOf(true);
    const last = changed.lastIndexOf(true);
    if (first < 0) {
        return null;
    }

    let next = "";
    for (let index = first; index <= last; index += 1) {
        const section = sectionByKey.get(keys[index])!;
        next += text.slice(section.range.start, section.range.end);
        if (index < last) {
            next += text.slice(sections[index].range.end, sections[index + 1].range.start);
        }
    }

    return {
        range: { start: sections[first].range.start, end: sections[last].range.end },
        text: next,
    };
}
