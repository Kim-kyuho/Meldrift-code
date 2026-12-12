import fs from "node:fs";
import path from "node:path";
import * as vscode from "vscode";
import type { LanguageAdapter, WorkspaceIndex } from "../languages/language-adapter";
import { isPathEndingWith } from "../languages/workspace-paths";

export type ImportEdge = {
    specifier: string;
    target: string;
};

const excludedFolders = ["node_modules", "dist", "out", "build", "coverage", ".next", ".git", ".vscode-test"];
const maxIndexedFiles = 20000;
const yieldEvery = 50;
const changeDelay = 300;
const nodeModulesSegment = `${path.sep}node_modules${path.sep}`;

export function realPathOf(filePath: string): string {
    try {
        return fs.realpathSync(filePath);
    } catch {
        return filePath;
    }
}

const yieldToEventLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

const scopeOf = (qualifiedName: string) => qualifiedName.slice(0, Math.max(0, qualifiedName.lastIndexOf(".")));

async function readText(filePath: string): Promise<string | null> {
    try {
        return await fs.promises.readFile(filePath, "utf8");
    } catch {
        return null;
    }
}

export class ImportIndex implements vscode.Disposable, WorkspaceIndex {
    private readonly importsBySource = new Map<string, ImportEdge[]>();
    private readonly importersByTarget = new Map<string, Set<string>>();
    private readonly filesByBaseName = new Map<string, Set<string>>();
    private readonly declarationsByFile = new Map<string, string[]>();
    private readonly filesByDeclaration = new Map<string, Set<string>>();
    private readonly changeEmitter = new vscode.EventEmitter<void>();
    private readonly disposables: vscode.Disposable[] = [];
    private readonly pendingFiles = new Set<string>();
    private changeTimer: NodeJS.Timeout | null = null;
    private building: Promise<void> | null = null;
    private ready = false;

    readonly onDidChange = this.changeEmitter.event;

    constructor(private readonly adapter: LanguageAdapter) {}

    get isReady(): boolean {
        return this.ready;
    }

    start(): Promise<void> {
        if (!this.building) {
            this.watch();
            this.building = this.build().catch((error: unknown) => {
                console.error("[Meldrift Code] Failed to build the import index", error);
            });
        }
        return this.building;
    }

    importersOf(filePath: string): string[] {
        return [...(this.importersByTarget.get(realPathOf(filePath)) ?? [])].sort();
    }

    importsOf(filePath: string): ImportEdge[] {
        return this.importsBySource.get(realPathOf(filePath)) ?? [];
    }

    filesEndingWith(pathSuffix: string): string[] {
        const baseName = pathSuffix.slice(pathSuffix.lastIndexOf("/") + 1);
        return [...(this.filesByBaseName.get(baseName) ?? [])].filter((file) => isPathEndingWith(file, pathSuffix));
    }

    filesDeclaring(qualifiedName: string): string[] {
        return [...(this.filesByDeclaration.get(qualifiedName) ?? [])];
    }

    dispose() {
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
        }
        for (const disposable of this.disposables) {
            disposable.dispose();
        }
        this.changeEmitter.dispose();
    }

    private async build() {
        await this.adapter.prepare();

        const excludeGlob = `**/{${[...excludedFolders, ...this.adapter.indexExclude].join(",")}}/**`;
        const uris = await vscode.workspace.findFiles(this.adapter.indexInclude, excludeGlob, maxIndexedFiles);
        const files = uris.map((uri) => uri.fsPath);
        files.forEach((file) => this.addKnownFile(file));

        if (this.adapter.readDeclarations) {
            await this.forEachFile(files, (file) => this.updateDeclarations(file));
        }
        await this.forEachFile(files, (file) => this.indexFile(file));

        this.ready = true;
        this.changeEmitter.fire();
    }

    private async forEachFile(files: string[], task: (file: string) => Promise<unknown>) {
        for (let index = 0; index < files.length; index += 1) {
            await task(files[index]);
            if (index % yieldEvery === yieldEvery - 1) {
                await yieldToEventLoop();
            }
        }
    }

    private watch() {
        const watcher = vscode.workspace.createFileSystemWatcher(this.adapter.indexInclude);
        const queue = (uri: vscode.Uri) => this.queueFile(uri.fsPath);
        const queueWithSiblings = (uri: vscode.Uri) => {
            this.queueFile(uri.fsPath);
            this.queueSiblings(uri.fsPath);
        };

        this.disposables.push(
            watcher,
            watcher.onDidCreate(queueWithSiblings),
            watcher.onDidChange(queue),
            watcher.onDidDelete(queueWithSiblings),
        );

        if (this.adapter.configInclude) {
            const configWatcher = vscode.workspace.createFileSystemWatcher(this.adapter.configInclude);
            const resetResolution = () => this.resetResolution();
            this.disposables.push(
                configWatcher,
                configWatcher.onDidCreate(resetResolution),
                configWatcher.onDidChange(resetResolution),
                configWatcher.onDidDelete(resetResolution),
            );
        }
    }

    private queueFile(filePath: string) {
        if (filePath.includes(nodeModulesSegment)) {
            return;
        }

        this.pendingFiles.add(filePath);
        this.scheduleFlush();
    }

    private queueSiblings(filePath: string) {
        const directory = path.dirname(filePath);

        for (const files of this.filesByBaseName.values()) {
            for (const file of files) {
                if (path.dirname(file) === directory) {
                    this.pendingFiles.add(file);
                }
            }
        }
        this.scheduleFlush();
    }

    private scheduleFlush() {
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
        }
        this.changeTimer = setTimeout(() => {
            void this.flushPendingFiles();
        }, changeDelay);
    }

    private async flushPendingFiles() {
        this.changeTimer = null;
        const files = new Set(this.pendingFiles);
        this.pendingFiles.clear();

        if (this.adapter.readDeclarations) {
            for (const filePath of [...files]) {
                const changedScopes = await this.updateDeclarations(filePath);
                this.filesInScopes(changedScopes).forEach((file) => files.add(file));
            }
        }

        for (const filePath of files) {
            await this.indexFile(filePath);
        }
        this.changeEmitter.fire();
    }

    private resetResolution() {
        this.adapter.clearResolutionCache();
        for (const source of this.importsBySource.keys()) {
            this.pendingFiles.add(source);
        }
        this.scheduleFlush();
    }

    private addKnownFile(filePath: string) {
        const baseName = path.basename(filePath);
        const files = this.filesByBaseName.get(baseName) ?? new Set<string>();
        files.add(filePath);
        this.filesByBaseName.set(baseName, files);
    }

    private forgetFile(filePath: string) {
        this.filesByBaseName.get(path.basename(filePath))?.delete(filePath);
    }

    private async updateDeclarations(filePath: string): Promise<Set<string>> {
        const text = await readText(filePath);
        const next = text === null ? [] : this.adapter.readDeclarations?.(text, filePath) ?? [];
        const previous = this.declarationsByFile.get(filePath) ?? [];

        for (const name of previous) {
            this.filesByDeclaration.get(name)?.delete(filePath);
        }
        for (const name of next) {
            const files = this.filesByDeclaration.get(name) ?? new Set<string>();
            files.add(filePath);
            this.filesByDeclaration.set(name, files);
        }

        if (next.length > 0) {
            this.declarationsByFile.set(filePath, next);
        } else {
            this.declarationsByFile.delete(filePath);
        }

        if (previous.join("\n") === next.join("\n")) {
            return new Set();
        }
        return new Set([...previous, ...next].map(scopeOf));
    }

    private filesInScopes(scopes: Set<string>): string[] {
        if (scopes.size === 0) {
            return [];
        }

        return [...this.declarationsByFile.entries()]
            .filter(([, declarations]) => declarations.some((name) => scopes.has(scopeOf(name))))
            .map(([file]) => file);
    }

    private removeSource(source: string) {
        for (const edge of this.importsBySource.get(source) ?? []) {
            this.importersByTarget.get(edge.target)?.delete(source);
        }
        this.importsBySource.delete(source);
    }

    private readSpecifiers(text: string, source: string): string[] {
        try {
            return this.adapter.readImportSpecifiers(text, source);
        } catch (error) {
            console.error("[Meldrift Code] Failed to read imports", source, error);
            return [];
        }
    }

    private async indexFile(filePath: string) {
        const source = realPathOf(filePath);
        this.removeSource(source);

        const text = await readText(source);
        if (text === null) {
            this.forgetFile(filePath);
            return;
        }
        this.addKnownFile(filePath);

        const edges: ImportEdge[] = [];
        for (const specifier of this.readSpecifiers(text, source)) {
            for (const resolved of this.adapter.resolveImport({ specifier, names: [] }, source, this)) {
                const target = realPathOf(resolved);
                const isDuplicate = edges.some((edge) => edge.specifier === specifier && edge.target === target);
                if (target === source || target.includes(nodeModulesSegment) || isDuplicate) {
                    continue;
                }

                edges.push({ specifier, target });
                const importers = this.importersByTarget.get(target) ?? new Set<string>();
                importers.add(source);
                this.importersByTarget.set(target, importers);
            }
        }

        this.importsBySource.set(source, edges);
    }
}
