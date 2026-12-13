import * as vscode from "vscode";
import { CodeCanvasSession, type FocusRequest } from "./CodeCanvasSession";
import { findFileAdapter, findLanguageAdapter, type LanguageAdapter } from "./languages/language-adapter";
import type { LayoutStore } from "./layout/LayoutStore";
import { ImportIndex } from "./links/ImportIndex";
import { renderWebviewHtml } from "./webview-html";

async function preparedAdapterOf(languageId: string): Promise<LanguageAdapter | null> {
    const adapter = findLanguageAdapter(languageId);
    if (!adapter) {
        return null;
    }

    try {
        await adapter.prepare();
        return adapter;
    } catch (error) {
        console.error("[Meldrift Code] Failed to load the parser", languageId, error);
        return null;
    }
}

function imageRootsOf(document: vscode.TextDocument, adapter: LanguageAdapter | null): vscode.Uri[] {
    if (adapter?.canvasKind !== "markdown") {
        return [];
    }

    const folders = vscode.workspace.workspaceFolders?.map((folder) => folder.uri) ?? [];
    return [...folders, vscode.Uri.joinPath(document.uri, "..")];
}

async function pickUri(uris: vscode.Uri[]): Promise<vscode.Uri | undefined> {
    if (uris.length <= 1) {
        return uris[0];
    }

    const picked = await vscode.window.showQuickPick(
        uris.map((uri) => ({ label: vscode.workspace.asRelativePath(uri, false), uri })),
        { placeHolder: "Select the file to open" },
    );
    return picked?.uri;
}

export class CodeCanvasEditorProvider implements vscode.CustomTextEditorProvider, vscode.Disposable {
    static readonly viewType = "meldriftCode.canvas";

    private readonly sessions = new Set<CodeCanvasSession>();
    private readonly importIndexes = new Map<LanguageAdapter, ImportIndex>();
    private readonly pendingFocus = new Map<string, FocusRequest>();

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly layoutStore: LayoutStore,
    ) {}

    async resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel) {
        const adapter = await preparedAdapterOf(document.languageId);

        panel.webview.options = {
            enableScripts: true,
            localResourceRoots: [
                vscode.Uri.joinPath(this.extensionUri, "dist", "webview"),
                ...imageRootsOf(document, adapter),
            ],
        };
        panel.webview.html = renderWebviewHtml(panel.webview, this.extensionUri);

        const session = new CodeCanvasSession(document, panel, adapter, {
            layoutStore: this.layoutStore,
            importIndexFor: (languageAdapter) => this.importIndexFor(languageAdapter),
            openLink: (from, key, inEditor) => this.openLink(from, key, inEditor),
        });

        this.sessions.add(session);
        panel.onDidDispose(() => {
            this.sessions.delete(session);
            session.dispose();
        });

        const uri = document.uri.toString();
        const focus = this.pendingFocus.get(uri);
        if (focus) {
            this.pendingFocus.delete(uri);
            session.focus(focus);
        }

        session.start();
    }

    dispose() {
        this.layoutStore.flush();
        for (const importIndex of this.importIndexes.values()) {
            importIndex.dispose();
        }
        this.importIndexes.clear();
    }

    private importIndexFor(adapter: LanguageAdapter): ImportIndex {
        let importIndex = this.importIndexes.get(adapter);
        if (!importIndex) {
            importIndex = new ImportIndex(adapter);
            this.importIndexes.set(adapter, importIndex);
        }
        return importIndex;
    }

    private async openLink(from: CodeCanvasSession, key: string, inEditor: boolean) {
        const link = from.linkTarget(key);
        if (!link) {
            vscode.window.setStatusBarMessage("Meldrift Code: this import could not be resolved.", 4000);
            return;
        }

        const uri = await pickUri(link.uris);
        if (!uri) {
            return;
        }

        if (inEditor) {
            await vscode.window.showTextDocument(uri, { preview: false });
            return;
        }

        if (link.external) {
            vscode.window.setStatusBarMessage("Meldrift Code: external package. Alt + open shows its source file.", 4000);
            return;
        }

        const existing = [...this.sessions].find((session) => session.document.uri.toString() === uri.toString());
        if (existing) {
            existing.panel.reveal(existing.panel.viewColumn);
            existing.focus(link.focus);
            return;
        }

        if (!findFileAdapter(uri.fsPath)) {
            await vscode.window.showTextDocument(uri, { preview: false });
            return;
        }

        this.pendingFocus.set(uri.toString(), link.focus);
        await vscode.commands.executeCommand("vscode.openWith", uri, CodeCanvasEditorProvider.viewType, {
            preview: false,
        });
    }
}
