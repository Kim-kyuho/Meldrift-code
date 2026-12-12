import type * as vscode from "vscode";
import { emptyCanvasLayout, type CanvasLayout, type CardPosition, type ViewportState } from "../../shared/canvas-layout";

const layoutKeyPrefix = "layout:v2:";
const saveDelay = 500;
const maxStalePositions = 300;

function mergePositions(
    previous: Record<string, CardPosition>,
    updates: Record<string, CardPosition>,
    currentKeys: Set<string>,
): Record<string, CardPosition> {
    const merged: Record<string, CardPosition> = {};
    const staleKeys = Object.keys(previous).filter((key) => !currentKeys.has(key) && !updates[key]);
    const keptStaleKeys = staleKeys.slice(Math.max(0, staleKeys.length - maxStalePositions));

    for (const key of keptStaleKeys) {
        merged[key] = previous[key];
    }
    for (const [key, position] of Object.entries(previous)) {
        if (currentKeys.has(key)) {
            merged[key] = position;
        }
    }
    for (const [key, position] of Object.entries(updates)) {
        merged[key] = {
            x: Math.round(position.x),
            y: Math.round(position.y),
        };
    }

    return merged;
}

export class LayoutStore {
    private readonly pending = new Map<string, CanvasLayout>();
    private readonly timers = new Map<string, NodeJS.Timeout>();

    constructor(private readonly memento: vscode.Memento) {}

    read(filePath: string): CanvasLayout {
        const pending = this.pending.get(filePath);
        if (pending) {
            return pending;
        }

        const stored = this.memento.get<CanvasLayout>(`${layoutKeyPrefix}${filePath}`);
        return stored ?? emptyCanvasLayout;
    }

    updatePositions(filePath: string, updates: Record<string, CardPosition>, currentKeys: Set<string>) {
        const layout = this.read(filePath);
        this.schedule(filePath, {
            ...layout,
            positions: mergePositions(layout.positions, updates, currentKeys),
        });
    }

    resetPositions(filePath: string) {
        const layout = this.read(filePath);
        this.schedule(filePath, {
            ...layout,
            positions: {},
        });
    }

    updateViewport(filePath: string, viewport: ViewportState) {
        const layout = this.read(filePath);
        this.schedule(filePath, {
            ...layout,
            viewport,
        });
    }

    flush() {
        for (const filePath of [...this.timers.keys()]) {
            this.write(filePath);
        }
    }

    private schedule(filePath: string, layout: CanvasLayout) {
        this.pending.set(filePath, layout);

        const timer = this.timers.get(filePath);
        if (timer) {
            clearTimeout(timer);
        }
        this.timers.set(filePath, setTimeout(() => this.write(filePath), saveDelay));
    }

    private write(filePath: string) {
        const layout = this.pending.get(filePath);
        const timer = this.timers.get(filePath);

        if (timer) {
            clearTimeout(timer);
        }
        this.timers.delete(filePath);
        this.pending.delete(filePath);

        if (layout) {
            void this.memento.update(`${layoutKeyPrefix}${filePath}`, layout);
        }
    }
}
