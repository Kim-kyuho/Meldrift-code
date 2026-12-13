import type { CodeObject, CodeRelation, MarkdownContent } from "../../../shared/code-objects";
import { parseMarkdownDocument, type MarkdownAttachment, type MarkdownSection } from "./markdown-sections";

function markdownObjectOf(
    key: string,
    kind: CodeObject["kind"],
    detail: string,
    name: string,
    range: CodeObject["range"],
    nameRange: CodeObject["nameRange"],
    markdown: MarkdownContent,
): CodeObject {
    return {
        key,
        kind,
        detail,
        name,
        frameKey: null,
        range,
        nameRange,
        aliases: [],
        effectDeps: null,
        importTarget: null,
        returnItems: null,
        markdown,
    };
}

function memoObjectOf(section: MarkdownSection): CodeObject {
    return markdownObjectOf(
        section.key,
        "memo",
        section.level === null ? "text" : `h${section.level}`,
        section.title,
        section.range,
        section.titleRange,
        { type: "memo", text: section.text, level: section.level },
    );
}

function attachmentContentOf(attachment: MarkdownAttachment): MarkdownContent {
    if (attachment.type === "mermaid") {
        return { type: "mermaid", code: attachment.code };
    }
    if (attachment.type === "table") {
        return { type: "table", columns: attachment.columns, aligns: attachment.aligns, rows: attachment.rows };
    }
    return { type: "image", alt: attachment.alt, src: attachment.src, uri: null };
}

function attachmentObjectOf(attachment: MarkdownAttachment): CodeObject {
    return markdownObjectOf(
        attachment.key,
        attachment.type,
        attachment.type,
        "",
        attachment.range,
        attachment.range,
        attachmentContentOf(attachment),
    );
}

export function extractMarkdownObjects(text: string): CodeObject[] {
    const objects: CodeObject[] = [];

    for (const section of parseMarkdownDocument(text).sections) {
        objects.push(memoObjectOf(section));
        for (const attachment of section.attachments) {
            objects.push(attachmentObjectOf(attachment));
        }
    }

    return objects;
}

export function resolveMarkdownRelations(text: string): CodeRelation[] {
    return parseMarkdownDocument(text).sections.flatMap((section) => {
        return section.attachments.map((attachment): CodeRelation => ({
            from: section.key,
            to: attachment.key,
            kind: "attach",
        }));
    });
}
