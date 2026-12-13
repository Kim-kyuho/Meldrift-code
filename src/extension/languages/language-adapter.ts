import path from "node:path";
import type { CanvasKind, CodeExport, CodeObject, CodeRelation } from "../../shared/code-objects";
import { cSharpAdapter } from "./csharp/csharp-adapter";
import { javaAdapter } from "./java/java-adapter";
import { markdownAdapter } from "./markdown/markdown-adapter";
import { pythonAdapter } from "./python/python-adapter";
import { typeScriptAdapter } from "./typescript/typescript-adapter";

export type ImportSpec = {
    specifier: string;
    names: string[];
};

export type WorkspaceIndex = {
    filesEndingWith(pathSuffix: string): string[];
    filesDeclaring(qualifiedName: string): string[];
};

export interface LanguageAdapter {
    readonly canvasKind: CanvasKind;
    readonly languageIds: readonly string[];
    readonly fileExtensions: readonly string[];
    readonly indexInclude: string;
    readonly indexExclude: readonly string[];
    readonly configInclude: string | null;
    prepare(): Promise<void>;
    extractCodeObjects(text: string, fileName: string, workspace: WorkspaceIndex): CodeObject[];
    resolveLocalRelations(text: string, fileName: string, objects: CodeObject[]): CodeRelation[];
    readDeclarations?(text: string, fileName: string): string[];
    readImportSpecifiers(text: string, fileName: string): string[];
    readImports(text: string, fileName: string): ImportSpec[];
    resolveImport(spec: ImportSpec, fileName: string, workspace: WorkspaceIndex): string[];
    extractExports(text: string, fileName: string, objects: CodeObject[]): CodeExport[];
    clearResolutionCache(): void;
}

export const emptyWorkspaceIndex: WorkspaceIndex = {
    filesEndingWith: () => [],
    filesDeclaring: () => [],
};

const languageAdapters: LanguageAdapter[] = [typeScriptAdapter, javaAdapter, cSharpAdapter, pythonAdapter, markdownAdapter];

export function findLanguageAdapter(languageId: string): LanguageAdapter | null {
    return languageAdapters.find((adapter) => adapter.languageIds.includes(languageId)) ?? null;
}

export function findFileAdapter(fileName: string): LanguageAdapter | null {
    const extension = path.extname(fileName).toLowerCase();
    return languageAdapters.find((adapter) => adapter.fileExtensions.includes(extension)) ?? null;
}
