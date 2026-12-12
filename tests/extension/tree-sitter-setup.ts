import path from "node:path";
import type { WorkspaceIndex } from "../../src/extension/languages/language-adapter";
import { configureTreeSitter } from "../../src/extension/languages/tree-sitter/tree-sitter-runtime";
import { isPathEndingWith } from "../../src/extension/languages/workspace-paths";

const wasmPackages = new Map([
    ["web-tree-sitter.wasm", "web-tree-sitter"],
    ["tree-sitter-java.wasm", "tree-sitter-java"],
    ["tree-sitter-c_sharp.wasm", "tree-sitter-c-sharp"],
    ["tree-sitter-python.wasm", "tree-sitter-python"],
]);

export function useNodeModulesGrammars() {
    configureTreeSitter((fileName) => path.resolve("node_modules", wasmPackages.get(fileName) ?? "", fileName));
}

export function workspaceOf(files: string[], declarations: Record<string, string[]> = {}): WorkspaceIndex {
    return {
        filesEndingWith: (pathSuffix) => files.filter((file) => isPathEndingWith(file, pathSuffix)),
        filesDeclaring: (qualifiedName) => declarations[qualifiedName] ?? [],
    };
}
