import { describe, expect, it } from "vitest";
import { extractMarkdownObjects } from "../../src/extension/languages/markdown/markdown-objects";
import {
    attachmentKeyAt,
    createAttachmentText,
    createSectionText,
    deleteObjectText,
    editAttachmentText,
    editedSectionKeyOf,
    editSectionText,
    moveAttachmentText,
    reorderSectionsText,
    sectionKeyAt,
    type TextEdit,
} from "../../src/extension/languages/markdown/markdown-edits";

const applyEdit = (text: string, edit: TextEdit | null) => {
    if (!edit) {
        throw new Error("Expected an edit");
    }
    return text.slice(0, edit.range.start) + edit.text + text.slice(edit.range.end);
};

const document = `Intro.

# A

Text A.

## A1

Text A1.

# B

Text B.
`;

describe("editSectionText", () => {
    it("replaces the section body and keeps the gap after it", () => {
        const edit = editSectionText(document, "section:A", "# A\n\nChanged.\n");
        expect(applyEdit(document, edit)).toBe(document.replace("Text A.", "Changed."));
    });

    it("writes attachments after the text", () => {
        const text = "# A\n\nBefore.\n\n| x |\n| --- |\n| 1 |\n\nAfter.\n";
        const edit = editSectionText(text, "section:A", "# A\n\nBefore.\n\nAfter!");
        expect(applyEdit(text, edit)).toBe("# A\n\nBefore.\n\nAfter!\n\n| x |\n| --- |\n| 1 |\n");
    });

    it("uses the line ending of the file", () => {
        const text = "# A\r\n\r\nOld\r\n";
        expect(applyEdit(text, editSectionText(text, "section:A", "# A\n\nNew"))).toBe("# A\r\n\r\nNew\r\n");
    });

    it("skips empty and unchanged text", () => {
        expect(editSectionText(document, "section:A", "\n  \n")).toBeNull();
        expect(editSectionText(document, "section:A", "# A\n\nText A.")).toBeNull();
        expect(editSectionText(document, "section:missing", "x")).toBeNull();
    });

    it("finds the edited section after a heading change", () => {
        const edit = editSectionText(document, "section:A", "# Renamed\n\nText A.")!;
        expect(editedSectionKeyOf(applyEdit(document, edit), edit)).toBe("section:Renamed");
    });

    it("reports no section when the text splits or merges", () => {
        const split = editSectionText(document, "section:A", "# A\n\nText A.\n\n# C\n\nMore.")!;
        expect(editedSectionKeyOf(applyEdit(document, split), split)).toBeNull();

        const merged = editSectionText(document, "section:B", "Text B.")!;
        expect(editedSectionKeyOf(applyEdit(document, merged), merged)).toBeNull();
    });
});

describe("createSectionText", () => {
    it("adds a section after the subsections of the selected memo", () => {
        const insert = createSectionText(document, "section:A");
        const text = applyEdit(document, insert.edit);

        expect(text).toBe(document.replace("# B", "# New memo\n\n# B"));
        expect(sectionKeyAt(text, insert.start)).toBe("section:New memo");
    });

    it("uses the level of the selected memo and the memo of a selected attachment", () => {
        const text = "# A\n\n## A1\n\n![x](x.png)\n\n## A2\n";
        const insert = createSectionText(text, "section:A/A1/image#1");
        expect(applyEdit(text, insert.edit)).toBe("# A\n\n## A1\n\n![x](x.png)\n\n## New memo\n\n## A2\n");
    });

    it("appends at the top level when nothing is selected", () => {
        const insert = createSectionText(document, null);
        const text = applyEdit(document, insert.edit);

        expect(text).toBe(`${document}\n# New memo\n`);
        expect(sectionKeyAt(text, insert.start)).toBe("section:New memo");
        expect(applyEdit("", createSectionText("", null).edit)).toBe("# New memo\n");
        expect(applyEdit("## X", createSectionText("## X", null).edit)).toBe("## X\n\n## New memo");
    });
});

describe("createAttachmentText", () => {
    const table = "| Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n|  |  |";
    const mermaid = "```mermaid\nflowchart LR\n    A[\"Start\"] --> B[\"Mermaid Card\"]\n```";

    it("adds an attachment at the end of the selected memo before its subsections", () => {
        const insert = createAttachmentText(document, "section:A", { kind: "table" });
        const text = applyEdit(document, insert.edit);

        expect(text).toBe(document.replace("Text A.\n", `Text A.\n\n${table}\n`));
        expect(attachmentKeyAt(text, insert.start)).toBe("section:A/table#1");
    });

    it("adds an attachment right after the selected attachment", () => {
        const source = "# A\n\n![x](x.png)\n\nAfter.\n";
        const insert = createAttachmentText(source, "section:A/image#1", { kind: "mermaid" });
        const text = applyEdit(source, insert.edit);

        expect(text).toBe(`# A\n\n![x](x.png)\n\n${mermaid}\n\nAfter.\n`);
        expect(attachmentKeyAt(text, insert.start)).toBe("section:A/mermaid#1");
    });

    it("adds to the last section when nothing is selected", () => {
        const insert = createAttachmentText(document, null, { kind: "table" });
        const text = applyEdit(document, insert.edit);

        expect(text).toBe(document.replace("Text B.\n", `Text B.\n\n${table}\n`));
        expect(attachmentKeyAt(text, insert.start)).toBe("section:B/table#1");
        expect(applyEdit("", createAttachmentText("", null, { kind: "mermaid" }).edit)).toBe(`${mermaid}\n`);
    });

    it("uses the line ending of the file", () => {
        const source = "# A\r\n\r\nText.\r\n";
        const text = applyEdit(source, createAttachmentText(source, "section:A", { kind: "table" }).edit);

        expect(text).toBe(`# A\r\n\r\nText.\r\n\r\n${table.replace(/\n/g, "\r\n")}\r\n`);
    });

    it("escapes an image so that it is read back as the same image", () => {
        const source = "# A\n";
        const image = { kind: "image" as const, alt: "a [b]", src: "img dir/My (1)%.png" };
        const text = applyEdit(source, createAttachmentText(source, "section:A", image).edit);

        expect(text).toBe("# A\n\n![a \\[b\\]](img%20dir/My%20%281%29%25.png)\n");
        const object = extractMarkdownObjects(text).find((candidate) => candidate.key === "section:A/image#1");
        expect(object?.markdown).toMatchObject({ type: "image", alt: "a [b]", src: "img%20dir/My%20%281%29%25.png" });
    });
});

describe("editAttachmentText", () => {
    it("writes a table with its alignments and escaped cells", () => {
        const source = "# A\n\nBefore.\n\n| a | b |\n| :--- | ---: |\n| 1 | 2 |\n\nAfter.\n";
        const content = {
            type: "table" as const,
            columns: ["a", "b|c", "d"],
            aligns: ["left" as const, "right" as const, null],
            rows: [["1", "two\nlines", ""]],
        };
        const text = applyEdit(source, editAttachmentText(source, "section:A/table#1", content));

        expect(text).toBe("# A\n\nBefore.\n\n| a | b\\|c | d |\n| :--- | ---: | --- |\n| 1 | two<br>lines |  |\n\nAfter.\n");
        const object = extractMarkdownObjects(text).find((candidate) => candidate.key === "section:A/table#1");
        expect(object?.markdown).toEqual(content);
    });

    it("doubles the backslashes before a pipe so the cell is not split", () => {
        const source = "# A\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n";
        const content = {
            type: "table" as const,
            columns: ["a", "b"],
            aligns: [null, null],
            rows: [["a\\|b", "c\\\\|d"], ["C:\\Users\\", "x\\*y"]],
        };
        const text = applyEdit(source, editAttachmentText(source, "section:A/table#1", content));

        expect(text).toBe("# A\n\n| a | b |\n| --- | --- |\n| a\\\\\\|b | c\\\\\\\\\\|d |\n| C:\\Users\\ | x\\*y |\n");
        const object = extractMarkdownObjects(text).find((candidate) => candidate.key === "section:A/table#1");
        expect(object?.markdown).toEqual(content);
    });

    it("replaces only the lines inside the Mermaid fence", () => {
        const source = "# A\r\n\r\n~~~~mermaid\r\ngraph TD\r\n~~~~\r\n";
        const edit = editAttachmentText(source, "section:A/mermaid#1", { type: "mermaid", code: "graph LR\n  A --> B\n" });

        expect(applyEdit(source, edit)).toBe("# A\r\n\r\n~~~~mermaid\r\ngraph LR\r\n  A --> B\r\n~~~~\r\n");
    });

    it("does not write an empty or unchanged attachment", () => {
        const source = "# A\n\n```mermaid\ngraph TD\n```\n";

        expect(editAttachmentText(source, "section:A/mermaid#1", { type: "mermaid", code: " \n" })).toBeNull();
        expect(editAttachmentText(source, "section:A/mermaid#1", { type: "mermaid", code: "graph TD" })).toBeNull();
        expect(editAttachmentText(source, "section:A/table#1", { type: "mermaid", code: "graph LR" })).toBeNull();
    });
});

describe("moveAttachmentText", () => {
    it("moves an attachment to the end of a later section", () => {
        const source = "# A\n\nText A.\n\n![x](x.png)\n\n| t |\n| --- |\n\n# B\n\nText B.\n\n```mermaid\ngraph TD\n```\n";
        const insert = moveAttachmentText(source, "section:A/image#1", "section:B");
        if (!insert) {
            throw new Error("Expected a move");
        }
        const text = applyEdit(source, insert.edit);

        expect(text).toBe("# A\n\nText A.\n\n| t |\n| --- |\n\n# B\n\nText B.\n\n```mermaid\ngraph TD\n```\n\n![x](x.png)\n");
        expect(attachmentKeyAt(text, insert.start)).toBe("section:B/image#1");
    });

    it("moves an attachment to an earlier section before its subsections", () => {
        const source = "# A\n\nText A.\n\n## A1\n\nText A1.\n\n# B\n\n| t |\n| --- |\n";
        const insert = moveAttachmentText(source, "section:B/table#1", "section:A");
        if (!insert) {
            throw new Error("Expected a move");
        }
        const text = applyEdit(source, insert.edit);

        expect(text).toBe("# A\n\nText A.\n\n| t |\n| --- |\n\n## A1\n\nText A1.\n\n# B\n");
        expect(attachmentKeyAt(text, insert.start)).toBe("section:A/table#1");
    });

    it("does nothing for the section the attachment is already in", () => {
        const source = "# A\n\n![x](x.png)\n";
        expect(moveAttachmentText(source, "section:A/image#1", "section:A")).toBeNull();
        expect(moveAttachmentText(source, "section:A/image#1", "section:Missing")).toBeNull();
    });
});

describe("deleteObjectText", () => {
    it("deletes only the memo section and keeps its subsections", () => {
        expect(applyEdit(document, deleteObjectText(document, "section:A"))).toBe(document.replace("# A\n\nText A.\n\n", ""));
    });

    it("keeps the end of the file when the last section is deleted", () => {
        expect(applyEdit(document, deleteObjectText(document, "section:B"))).toBe(document.replace("\n\n# B\n\nText B.", ""));
    });

    it("deletes an attachment with one of the blank lines around it", () => {
        const text = "# A\n\nBefore.\n\n![x](x.png)\n\nAfter.\n";
        expect(applyEdit(text, deleteObjectText(text, "section:A/image#1"))).toBe("# A\n\nBefore.\n\nAfter.\n");
    });

    it("deletes the blank line before an attachment at the end of the file", () => {
        const text = "# A\n\nText.\n\n| x |\n| --- |\n";
        expect(applyEdit(text, deleteObjectText(text, "section:A/table#1"))).toBe("# A\n\nText.\n");
    });

    it("deletes an attachment on the last line", () => {
        const text = "# A\n\n| x |\n| --- |";
        expect(applyEdit(text, deleteObjectText(text, "section:A/table#1"))).toBe("# A\n");
    });
});

describe("reorderSectionsText", () => {
    it("moves section bodies and keeps the gaps in place", () => {
        const text = "# A\nOne\n\n\n# B\nTwo\n\n# C\nThree";
        const edit = reorderSectionsText(text, ["section:C", "section:A", "section:B"]);
        expect(applyEdit(text, edit)).toBe("# C\nThree\n\n\n# A\nOne\n\n# B\nTwo");
    });

    it("moves a section together with its subsections", () => {
        const keys = ["section:", "section:B", "section:A", "section:A/A1"];
        expect(applyEdit(document, reorderSectionsText(document, keys))).toBe(`Intro.

# B

Text B.

# A

Text A.

## A1

Text A1.
`);
    });

    it("rejects orders that do not match the file or move the intro", () => {
        expect(reorderSectionsText(document, ["section:", "section:A", "section:B"])).toBeNull();
        expect(reorderSectionsText(document, ["section:A", "section:", "section:A/A1", "section:B"])).toBeNull();
        expect(reorderSectionsText(document, ["section:", "section:A", "section:A/A1", "section:B"])).toBeNull();
    });
});
