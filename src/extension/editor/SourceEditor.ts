import * as vscode from "vscode";
import type { TextRange } from "../../shared/code-objects";

const cursorMoveDelay = 200;

export class SourceEditor implements vscode.Disposable {
    private readonly highlightType = vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        backgroundColor: new vscode.ThemeColor("editor.rangeHighlightBackground"),
        overviewRulerColor: new vscode.ThemeColor("editorOverviewRuler.rangeHighlightForeground"),
        overviewRulerLane: vscode.OverviewRulerLane.Full,
    });
    private highlightRange: TextRange | null = null;
    private movedCursorOffset: number | null = null;
    private pendingCursorOffset = 0;
    private cursorTimer: NodeJS.Timeout | null = null;
    private readonly disposables: vscode.Disposable[] = [];

    constructor(
        private readonly document: vscode.TextDocument,
        private readonly onCursorMove: (offset: number) => void,
    ) {}

    start() {
        this.disposables.push(
            this.highlightType,
            vscode.window.onDidChangeTextEditorSelection((event) => {
                if (event.textEditor.document === this.document) {
                    this.handleSelectionChange(event.textEditor);
                }
            }),
            vscode.window.onDidChangeVisibleTextEditors(() => this.applyHighlight()),
        );
    }

    async show(): Promise<vscode.TextEditor> {
        const visible = this.visibleEditor();
        if (visible) {
            return visible;
        }

        return vscode.window.showTextDocument(this.document, {
            viewColumn: vscode.ViewColumn.Beside,
            preserveFocus: true,
            preview: false,
        });
    }

    async reveal(range: TextRange, cursorOffset: number, focus: boolean) {
        let editor = await this.show();
        if (focus) {
            editor = await vscode.window.showTextDocument(this.document, {
                viewColumn: editor.viewColumn,
                preserveFocus: false,
                preview: false,
            });
        }

        const cursor = this.document.positionAt(cursorOffset);
        this.movedCursorOffset = cursorOffset;
        editor.selection = new vscode.Selection(cursor, cursor);

        const target = this.rangeOf(range);
        const visible = editor.visibleRanges.some((visibleRange) => visibleRange.contains(target));
        if (!visible) {
            editor.revealRange(new vscode.Range(target.start, target.start), vscode.TextEditorRevealType.AtTop);
        }
    }

    setHighlight(range: TextRange | null) {
        this.highlightRange = range;
        this.applyHighlight();
    }

    cursorOffset(): number | null {
        const editor = this.visibleEditor();
        return editor ? this.document.offsetAt(editor.selection.active) : null;
    }

    dispose() {
        if (this.cursorTimer) {
            clearTimeout(this.cursorTimer);
        }
        for (const disposable of this.disposables) {
            disposable.dispose();
        }
    }

    private visibleEditor(): vscode.TextEditor | undefined {
        return vscode.window.visibleTextEditors.find((editor) => editor.document === this.document);
    }

    private rangeOf(range: TextRange): vscode.Range {
        return new vscode.Range(this.document.positionAt(range.start), this.document.positionAt(range.end));
    }

    private applyHighlight() {
        const ranges = this.highlightRange ? [this.rangeOf(this.highlightRange)] : [];

        for (const editor of vscode.window.visibleTextEditors) {
            if (editor.document === this.document) {
                editor.setDecorations(this.highlightType, ranges);
            }
        }
    }

    private handleSelectionChange(editor: vscode.TextEditor) {
        const offset = this.document.offsetAt(editor.selection.active);

        if (this.movedCursorOffset !== null) {
            const movedOffset = this.movedCursorOffset;
            this.movedCursorOffset = null;
            if (movedOffset === offset) {
                return;
            }
        }

        this.pendingCursorOffset = offset;
        if (this.cursorTimer) {
            clearTimeout(this.cursorTimer);
        }
        this.cursorTimer = setTimeout(() => {
            this.cursorTimer = null;
            this.onCursorMove(this.pendingCursorOffset);
        }, cursorMoveDelay);
    }
}
