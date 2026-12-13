import type { LanguageAdapter } from "../language-adapter";
import { extractJavaExports } from "./java-exports";
import { readJavaImports, readJavaImportSpecifiers, resolveJavaImport } from "./java-imports";
import { extractJavaObjects } from "./java-objects";
import { resolveJavaRelations } from "./java-relations";
import { prepareJava } from "./java-source";

export const javaAdapter: LanguageAdapter = {
    canvasKind: "code",
    languageIds: ["java"],
    fileExtensions: [".java"],
    indexInclude: "**/*.java",
    indexExclude: ["target", ".gradle"],
    configInclude: null,
    prepare: prepareJava,
    extractCodeObjects: extractJavaObjects,
    resolveLocalRelations: resolveJavaRelations,
    readImportSpecifiers: readJavaImportSpecifiers,
    readImports: readJavaImports,
    resolveImport: resolveJavaImport,
    extractExports: extractJavaExports,
    clearResolutionCache: () => {},
};
