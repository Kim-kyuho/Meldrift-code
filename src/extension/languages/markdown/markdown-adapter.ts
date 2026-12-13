import type { LanguageAdapter } from "../language-adapter";
import { extractMarkdownObjects, resolveMarkdownRelations } from "./markdown-objects";

export const markdownAdapter: LanguageAdapter = {
    canvasKind: "markdown",
    languageIds: ["markdown"],
    fileExtensions: [".md"],
    indexInclude: "**/*.md",
    indexExclude: [],
    configInclude: null,
    prepare: async () => {},
    extractCodeObjects: (text) => extractMarkdownObjects(text),
    resolveLocalRelations: (text) => resolveMarkdownRelations(text),
    readImportSpecifiers: () => [],
    readImports: () => [],
    resolveImport: () => [],
    extractExports: () => [],
    clearResolutionCache: () => {},
};
