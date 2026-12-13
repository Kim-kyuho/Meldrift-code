import type { LanguageAdapter } from "../language-adapter";
import {
    clearTypeScriptResolutionCache,
    readTypeScriptImports,
    readTypeScriptImportSpecifiers,
    resolveTypeScriptImport,
} from "./typescript-imports";
import { extractTypeScriptExports } from "./typescript-exports";
import { extractTypeScriptObjects } from "./typescript-objects";
import { resolveTypeScriptRelations } from "./typescript-relations";

export const typeScriptAdapter: LanguageAdapter = {
    canvasKind: "code",
    languageIds: ["typescript", "typescriptreact", "javascript", "javascriptreact"],
    fileExtensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
    indexInclude: "**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
    indexExclude: [],
    configInclude: "**/{tsconfig,jsconfig}*.json",
    prepare: async () => {},
    extractCodeObjects: extractTypeScriptObjects,
    resolveLocalRelations: resolveTypeScriptRelations,
    readImportSpecifiers: readTypeScriptImportSpecifiers,
    readImports: readTypeScriptImports,
    resolveImport: resolveTypeScriptImport,
    extractExports: extractTypeScriptExports,
    clearResolutionCache: clearTypeScriptResolutionCache,
};
