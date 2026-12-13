import { z } from "zod";
import type { CanvasLayout } from "./canvas-layout";
import type { CanvasKind, CodeModel, ImporterLink } from "./code-objects";

const cardPositionSchema = z.object({
    x: z.number().finite(),
    y: z.number().finite(),
});

const cardSizeSchema = z.object({
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
});

const attachmentContentSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("table"),
        columns: z.array(z.string()),
        aligns: z.array(z.enum(["left", "center", "right"]).nullable()),
        rows: z.array(z.array(z.string())),
    }),
    z.object({
        type: z.literal("mermaid"),
        code: z.string(),
    }),
]);

export const newAttachmentKinds = ["table", "mermaid", "image"] as const;

export type NewAttachmentKind = (typeof newAttachmentKinds)[number];

export const webviewMessageSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("ready"),
    }),
    z.object({
        type: z.literal("selectObject"),
        key: z.string().nullable(),
        focusEditor: z.boolean(),
    }),
    z.object({
        type: z.literal("moveObjects"),
        positions: z.record(z.string(), cardPositionSchema),
    }),
    z.object({
        type: z.literal("resizeObjects"),
        sizes: z.record(z.string(), cardSizeSchema.nullable()),
    }),
    z.object({
        type: z.literal("saveViewport"),
        viewport: z.object({
            zoom: z.number().finite().positive(),
            scrollLeft: z.number().finite(),
            scrollTop: z.number().finite(),
        }),
    }),
    z.object({
        type: z.literal("openLink"),
        key: z.string(),
        inEditor: z.boolean(),
    }),
    z.object({
        type: z.literal("rearrangeCanvas"),
    }),
    z.object({
        type: z.literal("editSection"),
        key: z.string(),
        markdown: z.string(),
    }),
    z.object({
        type: z.literal("editAttachment"),
        key: z.string(),
        content: attachmentContentSchema,
    }),
    z.object({
        type: z.literal("createSection"),
        afterKey: z.string().nullable(),
    }),
    z.object({
        type: z.literal("createAttachment"),
        afterKey: z.string().nullable(),
        kind: z.enum(newAttachmentKinds),
    }),
    z.object({
        type: z.literal("moveAttachment"),
        key: z.string(),
        toKey: z.string(),
    }),
    z.object({
        type: z.literal("deleteObject"),
        key: z.string(),
    }),
    z.object({
        type: z.literal("reorderSections"),
        keys: z.array(z.string()),
    }),
]);

export type WebviewMessage = z.infer<typeof webviewMessageSchema>;

export type DocumentSnapshot = {
    text: string;
    model: CodeModel;
    dirtyKeys: string[];
};

export type RenamedKey = {
    from: string;
    to: string | null;
};

export type HostMessage =
    | ({
        type: "init";
        languageSupported: boolean;
        canvasKind: CanvasKind;
        layout: CanvasLayout;
        selectedKey: string | null;
    } & DocumentSnapshot)
    | ({ type: "documentChanged"; renamedKey: RenamedKey | null } & DocumentSnapshot)
    | {
        type: "externalLinks";
        importers: ImporterLink[];
        indexing: boolean;
    }
    | {
        type: "focusObject";
        key: string | null;
    }
    | {
        type: "layoutReset";
    }
    | {
        type: "editObject";
        key: string;
    };
