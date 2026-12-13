import type * as vscode from "vscode";
import { emptyCanvasLayout, type CanvasLayout, type CardPosition, type ViewportState } from "../../shared/canvas-layout";
import type { FixedCardSize } from "../../shared/markdown-card-size";

const layoutKeyPrefix = "layout:v2:";
const saveDelay = 500;
const maxStaleKeys = 300;

function mergeByKey<T>(
    previous: Record<string, T>,
    updates: Record<string, T>,
    currentKeys: Set<string>,
    round: (value: T) => T,
): Record<string, T> {
    const merged: Record<string, T> = {};
    const staleKeys = Object.keys(previous).filter((key) => !currentKeys.has(key) && !updates[key]);
    const keptStaleKeys = staleKeys.slice(Math.max(0, staleKeys.length - maxStaleKeys));

    for (const key of keptStaleKeys) {
        merged[key] = previous[key];
    }
    for (const [key, value] of Object.entries(previous)) {
        if (currentKeys.has(key)) {
            merged[key] = value;
        }
    }
    for (const [key, value] of Object.entries(updates)) {
        merged[key] = round(value);
    }

    return merged;
}

function roundPosition(position: CardPosition): CardPosition {
    return {
        x: Math.round(position.x),
        y: Math.round(position.y),
    };
}

function roundSize(size: FixedCardSize): FixedCardSize {
    return {
        width: Math.round(size.width),
        height: Math.round(size.height),
    };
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

        const stored = this.memento.get<Partial<CanvasLayout>>(`${layoutKeyPrefix}${filePath}`);
        return { ...emptyCanvasLayout, ...stored };
    }

    updatePositions(filePath: string, updates: Record<string, CardPosition>, currentKeys: Set<string>) {
        const layout = this.read(filePath);
        this.schedule(filePath, {
            ...layout,
            positions: mergeByKey(layout.positions, updates, currentKeys, roundPosition),
        });
    }

    updateSizes(filePath: string, updates: Record<string, FixedCardSize | null>, currentKeys: Set<string>) {
        const layout = this.read(filePath);
        const resized: Record<string, FixedCardSize> = {};
        const removedKeys: string[] = [];

        for (const [key, size] of Object.entries(updates)) {
            if (size) {
                resized[key] = size;
            } else {
                removedKeys.push(key);
            }
        }

        const sizes = mergeByKey(layout.sizes, resized, currentKeys, roundSize);
        for (const key of removedKeys) {
            delete sizes[key];
        }
        this.schedule(filePath, {
            ...layout,
            sizes,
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
