import type * as vscode from "vscode";
import { describe, expect, it } from "vitest";
import { LayoutStore } from "../../src/extension/layout/LayoutStore";

function memoryMemento(): vscode.Memento {
    const values = new Map<string, unknown>();

    return {
        keys: () => [...values.keys()],
        get: <T>(key: string, defaultValue?: T) => (values.has(key) ? values.get(key) as T : defaultValue),
        update: async (key: string, value: unknown) => {
            values.set(key, value);
        },
    } as vscode.Memento;
}

describe("LayoutStore", () => {
    it("clears every position of a file but keeps the viewport when reset", () => {
        const store = new LayoutStore(memoryMemento());
        const viewport = { zoom: 0.8, scrollLeft: 120, scrollTop: 40 };

        store.updatePositions("src/App.tsx", { App: { x: 10, y: 20 }, removed: { x: 30, y: 40 } }, new Set(["App"]));
        store.updateViewport("src/App.tsx", viewport);
        store.updatePositions("src/Other.tsx", { Other: { x: 1, y: 2 } }, new Set(["Other"]));
        store.resetPositions("src/App.tsx");
        store.flush();

        expect(store.read("src/App.tsx")).toEqual({ positions: {}, viewport, sizes: {} });
        expect(store.read("src/Other.tsx").positions).toEqual({ Other: { x: 1, y: 2 } });
    });

    it("keeps rounded card sizes through a position reset", () => {
        const store = new LayoutStore(memoryMemento());

        store.updateSizes("README.md", { "section:A": { width: 320.4, height: 180.6 } }, new Set(["section:A"]));
        store.resetPositions("README.md");
        store.flush();

        expect(store.read("README.md").sizes).toEqual({ "section:A": { width: 320, height: 181 } });
    });

    it("removes a card size sent as null", () => {
        const store = new LayoutStore(memoryMemento());
        const keys = new Set(["section:A/table#1", "section:A/table#2"]);

        store.updateSizes("README.md", {
            "section:A/table#1": { width: 400, height: 200 },
            "section:A/table#2": { width: 500, height: 300 },
        }, keys);
        store.updateSizes("README.md", { "section:A/table#1": null }, keys);

        expect(store.read("README.md").sizes).toEqual({ "section:A/table#2": { width: 500, height: 300 } });
    });

    it("reads a stored layout without sizes as empty sizes", async () => {
        const memento = memoryMemento();
        await memento.update("layout:v2:src/App.tsx", { positions: { App: { x: 1, y: 2 } }, viewport: null });

        expect(new LayoutStore(memento).read("src/App.tsx")).toEqual({
            positions: { App: { x: 1, y: 2 } },
            viewport: null,
            sizes: {},
        });
    });
});
