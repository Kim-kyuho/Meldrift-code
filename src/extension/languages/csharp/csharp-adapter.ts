import type { LanguageAdapter } from "../language-adapter";
import { extractCSharpExports } from "./csharp-exports";
import {
    readCSharpDeclarations,
    readCSharpImports,
    readCSharpImportSpecifiers,
    resolveCSharpImport,
} from "./csharp-imports";
import { extractCSharpObjects } from "./csharp-objects";
import { resolveCSharpRelations } from "./csharp-relations";
import { prepareCSharp } from "./csharp-source";

export const cSharpAdapter: LanguageAdapter = {
    canvasKind: "code",
    languageIds: ["csharp"],
    fileExtensions: [".cs"],
    indexInclude: "**/*.cs",
    indexExclude: ["bin", "obj"],
    configInclude: null,
    prepare: prepareCSharp,
    extractCodeObjects: extractCSharpObjects,
    resolveLocalRelations: resolveCSharpRelations,
    readDeclarations: readCSharpDeclarations,
    readImportSpecifiers: readCSharpImportSpecifiers,
    readImports: readCSharpImports,
    resolveImport: resolveCSharpImport,
    extractExports: extractCSharpExports,
    clearResolutionCache: () => {},
};
