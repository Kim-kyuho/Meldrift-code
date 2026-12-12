import * as vscode from "vscode";
import { CodeCanvasEditorProvider } from "./CodeCanvasEditorProvider";
import { configureTreeSitter } from "./languages/tree-sitter/tree-sitter-runtime";
import { LayoutStore } from "./layout/LayoutStore";

async function openCanvas(uri: vscode.Uri | undefined) {
    const target = uri ?? vscode.window.activeTextEditor?.document.uri;

    if (!target) {
        void vscode.window.showInformationMessage("Open a source file first.");
        return;
    }

    await vscode.commands.executeCommand("vscode.openWith", target, CodeCanvasEditorProvider.viewType, {
        preview: false,
    });
}

export function activate(context: vscode.ExtensionContext) {
    const grammarFolder = vscode.Uri.joinPath(context.extensionUri, "dist", "grammars");
    configureTreeSitter((fileName) => vscode.Uri.joinPath(grammarFolder, fileName).fsPath);

    const layoutStore = new LayoutStore(context.workspaceState);
    const provider = new CodeCanvasEditorProvider(context.extensionUri, layoutStore);

    context.subscriptions.push(
        vscode.window.registerCustomEditorProvider(CodeCanvasEditorProvider.viewType, provider, {
            webviewOptions: {
                retainContextWhenHidden: false,
            },
            supportsMultipleEditorsPerDocument: true,
        }),
        vscode.commands.registerCommand("meldriftCode.openCanvas", (uri?: vscode.Uri) => openCanvas(uri)),
        provider,
    );
}
