import { z } from "zod";
import type { CanvasLayout } from "./canvas-layout";
import type { CodeModel, ImporterLink } from "./code-objects";

const cardPositionSchema = z.object({
    x: z.number().finite(),
    y: z.number().finite(),
});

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
]);

export type WebviewMessage = z.infer<typeof webviewMessageSchema>;

export type DocumentSnapshot = {
    text: string;
    model: CodeModel;
    dirtyKeys: string[];
};

export type HostMessage =
    | ({
        type: "init";
        languageSupported: boolean;
        layout: CanvasLayout;
        selectedKey: string | null;
    } & DocumentSnapshot)
    | ({ type: "documentChanged" } & DocumentSnapshot)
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
    };
