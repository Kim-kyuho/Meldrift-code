import fs from "node:fs";
import path from "node:path";
import * as vscode from "vscode";
import {
    emptyCodeModel,
    exportKeysFor,
    importerKeyOf,
    innermostObjectAt,
    sourceObjectOf,
    type AttachmentContent,
    type CodeModel,
    type CodeObject,
    type ImporterLink,
} from "../shared/code-objects";
import {
    webviewMessageSchema,
    type HostMessage,
    type NewAttachmentKind,
    type RenamedKey,
    type WebviewMessage,
} from "../shared/protocol";
import { SourceEditor } from "./editor/SourceEditor";
import { emptyWorkspaceIndex, type LanguageAdapter, type WorkspaceIndex } from "./languages/language-adapter";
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
    type NewAttachment,
    type TextEdit,
} from "./languages/markdown/markdown-edits";
import type { LayoutStore } from "./layout/LayoutStore";
import { realPathOf, type ImportIndex } from "./links/ImportIndex";

export type FocusRequest =
    | { type: "key"; key: string }
    | { type: "exports"; names: string[] }
    | { type: "importOf"; filePath: string };

export type LinkTarget = {
    uris: vscode.Uri[];
    external: boolean;
    focus: FocusRequest;
};

export type CanvasServices = {
    layoutStore: LayoutStore;
    importIndexFor: (adapter: LanguageAdapter) => ImportIndex;
    openLink: (session: CodeCanvasSession, key: string, inEditor: boolean) => Promise<void>;
};

type ImporterSource = {
    filePath: string;
    names: string[];
};

const changeDelay = 150;
const rearrangeAction = "Rearrange";
const deleteAction = "Delete";
const maxRenameSteps = 20;
const urlSchemePattern = /^[a-z][a-z0-9+.-]*:/i;
const allowedImagePattern = /^(?:https:|data:image\/)/i;
const imageExtensions = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"];
const nodeModulesSegment = `${path.sep}node_modules${path.sep}`;

function decodedPathOf(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function deleteTargetOf(object: CodeObject): string {
    if (object.kind !== "memo") {
        return `this ${object.kind === "mermaid" ? "Mermaid diagram" : object.kind}`;
    }
    return object.name ? `the section "${object.name}"` : "the text before the first heading";
}

export class CodeCanvasSession implements vscode.Disposable {
    private model: CodeModel = emptyCodeModel;
    private modelText = "";
    private savedBlocks = new Map<string, string>();
    private importerSources: ImporterSource[] = [];
    private importers: ImporterLink[] = [];
    private importIndex: ImportIndex | null = null;
    private ready = false;
    private pendingFocus: FocusRequest | null = null;
    private selectedKey: string | null = null;
    private changeTimer: NodeJS.Timeout | null = null;
    private editQueue: Promise<void> = Promise.resolve();
    private readonly renamedKeys = new Map<string, string | null>();
    private readonly sourceEditor: SourceEditor;
    private readonly disposables: vscode.Disposable[] = [];

    constructor(
        readonly document: vscode.TextDocument,
        readonly panel: vscode.WebviewPanel,
        private readonly adapter: LanguageAdapter | null,
        private readonly services: CanvasServices,
    ) {
        this.sourceEditor = new SourceEditor(document, (offset) => this.handleCursorMove(offset));
    }

    start() {
        this.sourceEditor.start();
        void this.sourceEditor.show();

        if (this.adapter?.canvasKind === "code") {
            this.importIndex = this.services.importIndexFor(this.adapter);
            this.disposables.push(this.importIndex.onDidChange(() => this.handleIndexChange()));
        }

        this.disposables.push(
            this.sourceEditor,
            this.panel.webview.onDidReceiveMessage((message: unknown) => {
                void this.handleMessage(message);
            }),
            this.panel.onDidChangeViewState(() => {
                if (!this.panel.visible) {
                    this.ready = false;
                }
            }),
            vscode.workspace.onDidChangeTextDocument((event) => {
                if (event.document === this.document && event.contentChanges.length > 0) {
                    this.scheduleDocumentChange();
                }
            }),
            vscode.workspace.onDidSaveTextDocument((document) => {
                if (document === this.document) {
                    this.rememberSavedBlocks();
                    this.postDocumentChanged();
                }
            }),
        );
    }

    focus(request: FocusRequest) {
        if (!this.ready) {
            this.pendingFocus = request;
            return;
        }

        const key = this.resolveFocusKey(request);
        if (key) {
            this.post({ type: "focusObject", key });
            void this.selectObject(key, false);
        }
    }

    linkTarget(key: string): LinkTarget | null {
        const importer = this.importers.find((link) => link.key === key);
        if (importer) {
            return {
                uris: [vscode.Uri.parse(importer.uri)],
                external: false,
                focus: { type: "importOf", filePath: this.document.uri.fsPath },
            };
        }

        const target = this.model.objects.find((object) => object.key === key)?.importTarget;
        if (!target || target.uris.length === 0) {
            return null;
        }

        return {
            uris: target.uris.map((uri) => vscode.Uri.parse(uri)),
            external: target.external,
            focus: { type: "exports", names: target.names },
        };
    }

    dispose() {
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
        }
        for (const disposable of this.disposables) {
            disposable.dispose();
        }
    }

    private get relativePath(): string {
        return vscode.workspace.asRelativePath(this.document.uri, false);
    }

    private post(message: HostMessage) {
        void this.panel.webview.postMessage(message);
    }

    private async handleMessage(raw: unknown) {
        const parsed = webviewMessageSchema.safeParse(raw);
        if (!parsed.success) {
            return;
        }

        const message: WebviewMessage = parsed.data;

        switch (message.type) {
            case "ready":
                this.handleReady();
                break;
            case "selectObject":
                await this.selectObject(message.key, message.focusEditor);
                break;
            case "moveObjects":
                this.services.layoutStore.updatePositions(this.relativePath, message.positions, this.currentKeys());
                break;
            case "resizeObjects":
                this.services.layoutStore.updateSizes(this.relativePath, message.sizes, this.currentKeys());
                break;
            case "saveViewport":
                this.services.layoutStore.updateViewport(this.relativePath, message.viewport);
                break;
            case "openLink":
                await this.services.openLink(this, message.key, message.inEditor);
                break;
            case "rearrangeCanvas":
                await this.rearrangeCanvas();
                break;
            case "editSection":
                this.enqueueEdit(() => this.editSection(message.key, message.markdown));
                break;
            case "editAttachment":
                this.enqueueEdit(() => this.editAttachment(message.key, message.content));
                break;
            case "createSection":
                this.enqueueEdit(() => this.createSection(message.afterKey));
                break;
            case "createAttachment":
                this.enqueueEdit(() => this.createAttachment(message.afterKey, message.kind));
                break;
            case "moveAttachment":
                this.enqueueEdit(() => this.moveAttachment(message.key, message.toKey));
                break;
            case "deleteObject":
                this.enqueueEdit(() => this.deleteObject(message.key));
                break;
            case "reorderSections":
                this.enqueueEdit(() => this.reorderSections(message.keys));
                break;
        }
    }

    private enqueueEdit(task: () => Promise<void>) {
        this.editQueue = this.editQueue.then(task).catch((error: unknown) => {
            console.error("[Meldrift Code] Failed to edit the document", error);
        });
    }

    private async applyTextEdit(edit: TextEdit): Promise<boolean> {
        const range = new vscode.Range(this.document.positionAt(edit.range.start), this.document.positionAt(edit.range.end));
        const workspaceEdit = new vscode.WorkspaceEdit();
        workspaceEdit.replace(this.document.uri, range, edit.text);
        return vscode.workspace.applyEdit(workspaceEdit);
    }

    private liveKeyOf(key: string): string | null {
        let current: string | null = key;

        for (let step = 0; current !== null && step < maxRenameSteps; step += 1) {
            const candidate: string = current;
            if (this.model.objects.some((object) => object.key === candidate)) {
                return candidate;
            }
            current = this.renamedKeys.get(candidate) ?? null;
        }

        return null;
    }

    private async editSection(key: string, markdown: string) {
        this.refreshModel();
        const from = this.liveKeyOf(key);
        const edit = from ? editSectionText(this.modelText, from, markdown) : null;
        if (!from || !edit || !(await this.applyTextEdit(edit))) {
            return;
        }

        this.refreshModel();
        const to = editedSectionKeyOf(this.modelText, edit);
        if (to === from) {
            this.applyDocumentChange(null);
            return;
        }

        this.renamedKeys.set(from, to);
        if (to) {
            this.renamedKeys.delete(to);
        }
        if (this.selectedKey === from) {
            this.selectedKey = to ?? innermostObjectAt(this.model.objects, edit.range.start)?.key ?? null;
        }

        this.applyDocumentChange({ from, to });
        if (!to) {
            this.post({ type: "focusObject", key: this.selectedKey });
        }
    }

    private async editAttachment(key: string, content: AttachmentContent) {
        this.refreshModel();
        const liveKey = this.liveKeyOf(key);
        const edit = liveKey ? editAttachmentText(this.modelText, liveKey, content) : null;
        if (edit && (await this.applyTextEdit(edit))) {
            this.applyDocumentChange(null);
        }
    }

    private async createSection(afterKey: string | null) {
        this.refreshModel();
        const insert = createSectionText(this.modelText, afterKey ? this.liveKeyOf(afterKey) : null);
        if (!(await this.applyTextEdit(insert.edit))) {
            return;
        }

        this.refreshModel();
        const key = sectionKeyAt(this.modelText, insert.start);
        this.applyDocumentChange(null);
        if (key) {
            await this.selectObject(key, false);
            this.post({ type: "editObject", key });
        }
    }

    private async createAttachment(afterKey: string | null, kind: NewAttachmentKind) {
        const attachment = kind === "image" ? await this.pickImage() : { kind };
        if (!attachment) {
            return;
        }

        this.refreshModel();
        const insert = createAttachmentText(this.modelText, afterKey ? this.liveKeyOf(afterKey) : null, attachment);
        if (!(await this.applyTextEdit(insert.edit))) {
            return;
        }

        this.refreshModel();
        const key = attachmentKeyAt(this.modelText, insert.start);
        this.applyDocumentChange(null);
        if (!key) {
            return;
        }
        await this.selectObject(key, false);
        if (kind === "image") {
            this.post({ type: "focusObject", key });
        } else {
            this.post({ type: "editObject", key });
        }
    }

    private async moveAttachment(key: string, toKey: string) {
        this.refreshModel();
        const from = this.liveKeyOf(key);
        const target = this.liveKeyOf(toKey);
        const insert = from && target ? moveAttachmentText(this.modelText, from, target) : null;
        if (!from || !insert || !(await this.applyTextEdit(insert.edit))) {
            return;
        }

        this.refreshModel();
        const to = attachmentKeyAt(this.modelText, insert.start);
        this.renamedKeys.set(from, to);
        if (to) {
            this.renamedKeys.delete(to);
        }
        if (this.selectedKey === from) {
            this.selectedKey = to;
        }
        this.applyDocumentChange({ from, to });
    }

    private async pickImage(): Promise<NewAttachment | null> {
        const documentFolder = path.dirname(this.document.uri.fsPath);
        const picked = await vscode.window.showOpenDialog({
            defaultUri: vscode.Uri.file(documentFolder),
            canSelectMany: false,
            openLabel: "Add Image",
            filters: { Images: imageExtensions },
        });
        const imagePath = picked?.[0]?.fsPath;
        if (!imagePath) {
            return null;
        }

        return {
            kind: "image",
            alt: path.parse(imagePath).name,
            src: path.relative(documentFolder, imagePath).split(path.sep).join("/"),
        };
    }

    private async deleteObject(key: string) {
        this.refreshModel();
        const liveKey = this.liveKeyOf(key);
        const object = this.model.objects.find((candidate) => candidate.key === liveKey);
        if (!liveKey || !object) {
            return;
        }

        const choice = await vscode.window.showWarningMessage(
            `Delete ${deleteTargetOf(object)}?`,
            {
                modal: true,
                detail: object.kind === "memo"
                    ? "Its text and attachments are removed from the file. Subsections stay. You can undo it in the text editor."
                    : "It is removed from the file. You can undo it in the text editor.",
            },
            deleteAction,
        );
        if (choice !== deleteAction) {
            return;
        }

        this.refreshModel();
        const edit = deleteObjectText(this.modelText, liveKey);
        if (edit && (await this.applyTextEdit(edit))) {
            this.applyDocumentChange(null);
        }
    }

    private async reorderSections(keys: string[]) {
        this.refreshModel();
        const edit = reorderSectionsText(this.modelText, keys.map((key) => this.liveKeyOf(key) ?? key));
        if (edit && (await this.applyTextEdit(edit))) {
            this.applyDocumentChange(null);
        }
    }

    private async rearrangeCanvas() {
        const choice = await vscode.window.showWarningMessage(
            `Rearrange all cards in ${path.basename(this.document.uri.fsPath)}?`,
            {
                modal: true,
                detail: "Every card goes back to the default layout. Positions you set by hand in this canvas are replaced.",
            },
            rearrangeAction,
        );
        if (choice !== rearrangeAction) {
            return;
        }

        this.services.layoutStore.resetPositions(this.relativePath);
        this.post({ type: "layoutReset" });
    }

    private async selectObject(key: string | null, focusEditor: boolean) {
        this.refreshModel();
        this.selectedKey = key;

        const object = key ? sourceObjectOf(this.model, key) : null;
        this.sourceEditor.setHighlight(object?.range ?? null);
        if (object) {
            await this.sourceEditor.reveal(object.range, object.nameRange.start, focusEditor);
        }
    }

    private handleCursorMove(offset: number) {
        if (!this.ready) {
            return;
        }

        this.refreshModel();
        const object = innermostObjectAt(this.model.objects, offset);
        const selectedObject = this.selectedKey ? sourceObjectOf(this.model, this.selectedKey) : null;
        if (!object || object.key === selectedObject?.key) {
            return;
        }

        this.selectedKey = object.key;
        this.sourceEditor.setHighlight(object.range);
        this.post({ type: "focusObject", key: object.key });
    }

    private refreshSelection() {
        const key = this.selectedKey;
        if (!key) {
            return;
        }

        if (this.currentKeys().has(key)) {
            this.sourceEditor.setHighlight(sourceObjectOf(this.model, key)?.range ?? null);
            return;
        }

        const offset = this.sourceEditor.cursorOffset();
        const object = offset === null ? null : innermostObjectAt(this.model.objects, offset);
        this.selectedKey = object?.key ?? null;
        this.sourceEditor.setHighlight(object?.range ?? null);
        this.post({ type: "focusObject", key: this.selectedKey });
    }

    private handleReady() {
        this.ready = true;
        this.refreshModel();
        if (this.savedBlocks.size === 0) {
            this.rememberSavedBlocks();
        }

        this.post({
            type: "init",
            languageSupported: this.adapter !== null,
            canvasKind: this.adapter?.canvasKind ?? "code",
            layout: this.services.layoutStore.read(this.relativePath),
            selectedKey: this.selectedKey,
            ...this.snapshot(),
        });

        if (this.pendingFocus) {
            const request = this.pendingFocus;
            this.pendingFocus = null;
            this.focus(request);
        }

        this.startImportIndex();
    }

    private startImportIndex() {
        if (!this.importIndex) {
            return;
        }

        this.postExternalLinks();
        if (this.importIndex.isReady) {
            this.refreshImporters();
            return;
        }
        void this.importIndex.start();
    }

    private handleIndexChange() {
        const previousModel = JSON.stringify(this.model);
        this.modelText = this.document.getText();
        this.model = this.buildModel(this.modelText);
        this.refreshImporters();

        if (JSON.stringify(this.model) !== previousModel) {
            this.postDocumentChanged();
            this.refreshSelection();
        }
    }

    private scheduleDocumentChange() {
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
        }
        this.changeTimer = setTimeout(() => this.applyDocumentChange(null), changeDelay);
    }

    private applyDocumentChange(renamedKey: RenamedKey | null) {
        if (this.changeTimer) {
            clearTimeout(this.changeTimer);
            this.changeTimer = null;
        }

        this.refreshModel();
        this.updateImporterTargets();
        this.postDocumentChanged(renamedKey);
        this.postExternalLinks();
        this.refreshSelection();
    }

    private postDocumentChanged(renamedKey: RenamedKey | null = null) {
        if (!this.ready) {
            return;
        }
        this.post({ type: "documentChanged", renamedKey, ...this.snapshot() });
    }

    private postExternalLinks() {
        if (!this.ready || !this.importIndex) {
            return;
        }
        this.post({
            type: "externalLinks",
            importers: this.importers,
            indexing: !this.importIndex.isReady,
        });
    }

    private snapshot() {
        return {
            text: this.modelText,
            model: this.model,
            dirtyKeys: this.dirtyKeys(),
        };
    }

    private refreshModel() {
        const text = this.document.getText();
        if (text === this.modelText && this.model !== emptyCodeModel) {
            return;
        }

        this.modelText = text;
        this.model = this.buildModel(text);
    }

    private buildModel(text: string): CodeModel {
        if (!this.adapter) {
            return emptyCodeModel;
        }

        const fileName = this.document.uri.fsPath;

        try {
            const objects = this.adapter.extractCodeObjects(text, fileName, this.workspaceIndex());
            this.resolveImportTargets(objects, fileName);
            this.resolveImageUris(objects);

            return {
                objects,
                exports: this.adapter.extractExports(text, fileName, objects),
                relations: this.adapter.resolveLocalRelations(text, fileName, objects),
            };
        } catch (error) {
            console.error("[Meldrift Code] Failed to read code objects", error);
            return emptyCodeModel;
        }
    }

    private workspaceIndex(): WorkspaceIndex {
        return this.importIndex ?? emptyWorkspaceIndex;
    }

    private resolveImportTargets(objects: CodeObject[], fileName: string) {
        if (!this.adapter) {
            return;
        }

        for (const object of objects) {
            const target = object.importTarget;
            if (!target) {
                continue;
            }

            const spec = { specifier: target.specifier, names: target.names };
            const resolvedPaths = this.adapter.resolveImport(spec, fileName, this.workspaceIndex());
            if (resolvedPaths.length === 0) {
                continue;
            }

            const uris = resolvedPaths.map((resolvedPath) => vscode.Uri.file(resolvedPath));
            target.uris = uris.map((uri) => uri.toString());
            target.external = resolvedPaths.every((resolvedPath, index) => {
                return resolvedPath.includes(nodeModulesSegment) || !vscode.workspace.getWorkspaceFolder(uris[index]);
            });
        }
    }

    private resolveImageUris(objects: CodeObject[]) {
        for (const object of objects) {
            if (object.markdown?.type === "image") {
                object.markdown.uri = this.imageUriOf(object.markdown.src);
            }
        }
    }

    private imageUriOf(src: string): string | null {
        if (allowedImagePattern.test(src)) {
            return src;
        }
        if (urlSchemePattern.test(src) || src.startsWith("//")) {
            return null;
        }

        const filePath = decodedPathOf(src.split(/[?#]/)[0]);
        const root = vscode.workspace.getWorkspaceFolder(this.document.uri)?.uri;
        const target = filePath.startsWith("/") && root
            ? vscode.Uri.joinPath(root, filePath)
            : vscode.Uri.joinPath(this.document.uri, "..", filePath);
        return this.panel.webview.asWebviewUri(target).toString();
    }

    private rememberSavedBlocks() {
        const text = this.document.getText();
        const objects = this.modelText === text ? this.model.objects : this.buildModel(text).objects;

        this.savedBlocks = new Map(
            objects.map((object) => [object.key, text.slice(object.range.start, object.range.end)]),
        );
    }

    private dirtyKeys(): string[] {
        if (!this.document.isDirty) {
            return [];
        }

        return this.model.objects
            .filter((object) => {
                return this.savedBlocks.get(object.key) !== this.modelText.slice(object.range.start, object.range.end);
            })
            .map((object) => object.key);
    }

    private currentKeys(): Set<string> {
        const keys = new Set(this.model.objects.map((object) => object.key));
        for (const item of this.model.exports) {
            keys.add(item.key);
        }
        for (const importer of this.importers) {
            keys.add(importer.key);
        }
        return keys;
    }

    private refreshImporters() {
        if (!this.adapter || !this.importIndex) {
            return;
        }

        const ownPath = realPathOf(this.document.uri.fsPath);
        const sources: ImporterSource[] = [];

        for (const importerPath of this.importIndex.importersOf(ownPath)) {
            const specifiers = new Set(
                this.importIndex.importsOf(importerPath)
                    .filter((edge) => edge.target === ownPath)
                    .map((edge) => edge.specifier),
            );
            const names = new Set<string>();

            try {
                const text = fs.readFileSync(importerPath, "utf8");
                for (const spec of this.adapter.readImports(text, importerPath)) {
                    if (specifiers.has(spec.specifier)) {
                        spec.names.forEach((name) => names.add(name));
                    }
                }
            } catch {
                continue;
            }

            sources.push({ filePath: importerPath, names: [...names] });
        }

        this.importerSources = sources;
        this.updateImporterTargets();
        this.postExternalLinks();
    }

    private updateImporterTargets() {
        this.importers = this.importerSources.map((source) => {
            const uri = vscode.Uri.file(source.filePath);
            return {
                key: importerKeyOf(vscode.workspace.asRelativePath(uri, false)),
                uri: uri.toString(),
                label: path.basename(source.filePath),
                names: source.names,
                targets: exportKeysFor(this.model.exports, source.names),
            };
        });
    }

    private resolveFocusKey(request: FocusRequest): string | null {
        if (request.type === "key") {
            return request.key;
        }

        if (request.type === "exports") {
            const [key] = exportKeysFor(this.model.exports, request.names);
            const target = this.model.exports.find((item) => item.key === key);
            return target ? target.targetKey ?? target.key : null;
        }

        const targetPath = realPathOf(request.filePath);
        const importObject = this.model.objects.find((object) => {
            return object.importTarget?.uris.some((uri) => realPathOf(vscode.Uri.parse(uri).fsPath) === targetPath) ?? false;
        });
        return importObject?.key ?? null;
    }
}
