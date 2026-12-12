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

        expect(store.read("src/App.tsx")).toEqual({ positions: {}, viewport });
        expect(store.read("src/Other.tsx").positions).toEqual({ Other: { x: 1, y: 2 } });
    });
});
