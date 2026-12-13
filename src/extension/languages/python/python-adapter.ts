import type { LanguageAdapter } from "../language-adapter";
import { extractPythonExports } from "./python-exports";
import { readPythonImports, readPythonImportSpecifiers } from "./python-imports";
import { extractPythonObjects } from "./python-objects";
import { resolvePythonRelations } from "./python-relations";
import { preparePython, resolvePythonModule } from "./python-source";

export const pythonAdapter: LanguageAdapter = {
    canvasKind: "code",
    languageIds: ["python"],
    fileExtensions: [".py"],
    indexInclude: "**/*.py",
    indexExclude: [".venv", "venv", ".tox", "__pycache__", "site-packages"],
    configInclude: null,
    prepare: preparePython,
    extractCodeObjects: extractPythonObjects,
    resolveLocalRelations: resolvePythonRelations,
    readImportSpecifiers: readPythonImportSpecifiers,
    readImports: readPythonImports,
    resolveImport: resolvePythonModule,
    extractExports: extractPythonExports,
    clearResolutionCache: () => {},
};
