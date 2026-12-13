import { describe, expect, it } from "vitest";
import { extractMarkdownObjects, resolveMarkdownRelations } from "../../src/extension/languages/markdown/markdown-objects";
import { parseMarkdownDocument } from "../../src/extension/languages/markdown/markdown-sections";

const source = `---
title: Guide
---

Intro text.

# Install

Run the installer.

| Name | Value |
| :--- | ---: |
| a \\| b | **1** |

## macOS

![Screen](./images/mac.png)

\`\`\`mermaid
flowchart TD
    A --> B
\`\`\`

\`\`\`ts
# not a heading
\`\`\`

## macOS

Again.
`;

const sliceOf = (text: string, range: { start: number; end: number }) => text.slice(range.start, range.end);

describe("parseMarkdownDocument", () => {
    it("splits sections at ATX headings and skips front matter", () => {
        const { sections } = parseMarkdownDocument(source);

        expect(sections.map((section) => section.key)).toEqual([
            "section:",
            "section:Install",
            "section:Install/macOS",
            "section:Install/macOS#2",
        ]);
        expect(sections.map((section) => section.level)).toEqual([null, 1, 2, 2]);
        expect(sliceOf(source, sections[0].range)).toBe("Intro text.");
        expect(sliceOf(source, sections[1].titleRange)).toBe("Install");
        expect(sliceOf(source, sections[3].range)).toBe("## macOS\n\nAgain.");
    });

    it("turns tables, images and mermaid blocks into attachments", () => {
        const { sections } = parseMarkdownDocument(source);
        const install = sections[1];
        const mac = sections[2];

        expect(install.text).toBe("# Install\n\nRun the installer.");
        expect(install.attachments).toEqual([
            {
                type: "table",
                key: "section:Install/table#1",
                range: expect.any(Object),
                columns: ["Name", "Value"],
                aligns: ["left", "right"],
                rows: [["a | b", "**1**"]],
            },
        ]);
        expect(sliceOf(source, install.attachments[0].range)).toBe("| Name | Value |\n| :--- | ---: |\n| a \\| b | **1** |");

        expect(mac.attachments.map((attachment) => attachment.key)).toEqual([
            "section:Install/macOS/image#1",
            "section:Install/macOS/mermaid#1",
        ]);
        expect(mac.attachments[0]).toMatchObject({ alt: "Screen", src: "./images/mac.png" });
        expect(mac.attachments[1]).toMatchObject({ code: "flowchart TD\n    A --> B" });
        expect(sliceOf(source, mac.attachments[1].range)).toBe("```mermaid\nflowchart TD\n    A --> B\n```");
        expect(mac.text).toBe("## macOS\n\n\n\n```ts\n# not a heading\n```");
        expect(sliceOf(source, mac.range)).toMatch(/^## macOS[\s\S]*```ts\n# not a heading\n```$/);
    });

    it("keeps offsets of CRLF files", () => {
        const text = "# A\r\n\r\nBody\r\n\r\n## B\r\nMore\r\n";
        const { sections, eol } = parseMarkdownDocument(text);

        expect(eol).toBe("\r\n");
        expect(sections.map((section) => sliceOf(text, section.range))).toEqual(["# A\r\n\r\nBody", "## B\r\nMore"]);
        expect(sections[1].text).toBe("## B\nMore");
    });

    it("keeps an image inside a paragraph as memo text", () => {
        const text = "# A\nSee ![x](x.png)\n![y](y.png)\nend\n";
        const { sections } = parseMarkdownDocument(text);

        expect(sections[0].attachments).toEqual([]);
    });
});

describe("markdown objects", () => {
    it("makes memo and attachment cards linked by attach relations", () => {
        const objects = extractMarkdownObjects(source);

        expect(objects.map((object) => `${object.kind}:${object.key}`)).toEqual([
            "memo:section:",
            "memo:section:Install",
            "table:section:Install/table#1",
            "memo:section:Install/macOS",
            "image:section:Install/macOS/image#1",
            "mermaid:section:Install/macOS/mermaid#1",
            "memo:section:Install/macOS#2",
        ]);
        expect(objects[1]).toMatchObject({ detail: "h1", name: "Install", markdown: { type: "memo", level: 1 } });
        expect(resolveMarkdownRelations(source)).toEqual([
            { from: "section:Install", to: "section:Install/table#1", kind: "attach" },
            { from: "section:Install/macOS", to: "section:Install/macOS/image#1", kind: "attach" },
            { from: "section:Install/macOS", to: "section:Install/macOS/mermaid#1", kind: "attach" },
        ]);
    });
});
