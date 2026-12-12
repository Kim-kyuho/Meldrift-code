import type { ImportSpec, WorkspaceIndex } from "../language-adapter";
import { uniqueValues } from "../tree-sitter/syntax-tree";
import { cSharpDeclarationsOf, cSharpImportSpecsOf, filesDeclaringType, parseCSharp, qualify } from "./csharp-source";

export function readCSharpDeclarations(text: string, fileName: string): string[] {
    return cSharpDeclarationsOf(parseCSharp(text, fileName));
}

export function readCSharpImports(text: string, fileName: string): ImportSpec[] {
    return cSharpImportSpecsOf(parseCSharp(text, fileName));
}

export function readCSharpImportSpecifiers(text: string, fileName: string): string[] {
    return readCSharpImports(text, fileName).map((spec) => spec.specifier);
}

export function resolveCSharpImport(spec: ImportSpec, fileName: string, workspace: WorkspaceIndex): string[] {
    return uniqueValues([
        ...filesDeclaringType(spec.specifier, fileName, workspace),
        ...spec.names.flatMap((name) => filesDeclaringType(qualify(spec.specifier, name), fileName, workspace)),
    ]);
}
