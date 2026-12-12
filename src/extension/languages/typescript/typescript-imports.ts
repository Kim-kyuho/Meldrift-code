import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { ImportSpec } from "../language-adapter";
import { exportDeclarationNamesOf, importClauseNamesOf } from "./typescript-objects";
import { parseTypeScript } from "./typescript-source";

const defaultCompilerOptions: ts.CompilerOptions = {
    allowJs: true,
    jsx: ts.JsxEmit.Preserve,
};

const configHost: ts.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {},
};

const compilerOptionsByConfig = new Map<string, ts.CompilerOptions>();

function findProjectConfig(fileName: string): string | undefined {
    const directory = path.dirname(fileName);

    return ts.findConfigFile(directory, ts.sys.fileExists, "tsconfig.json") ??
        ts.findConfigFile(directory, ts.sys.fileExists, "jsconfig.json");
}

function compilerOptionsFor(fileName: string): ts.CompilerOptions {
    const configPath = findProjectConfig(fileName);
    if (!configPath) {
        return defaultCompilerOptions;
    }

    const cached = compilerOptionsByConfig.get(configPath);
    if (cached) {
        return cached;
    }

    const parsed = ts.getParsedCommandLineOfConfigFile(configPath, {}, configHost);
    const options = parsed ? { ...defaultCompilerOptions, ...parsed.options } : defaultCompilerOptions;
    compilerOptionsByConfig.set(configPath, options);
    return options;
}

export function clearTypeScriptResolutionCache() {
    compilerOptionsByConfig.clear();
}

export function readTypeScriptImportSpecifiers(text: string): string[] {
    return ts.preProcessFile(text, true, true).importedFiles.map((file) => file.fileName);
}

export function readTypeScriptImports(text: string, fileName: string): ImportSpec[] {
    const sourceFile = parseTypeScript(text, fileName);
    const imports: ImportSpec[] = [];

    for (const statement of sourceFile.statements) {
        if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
            imports.push({
                specifier: statement.moduleSpecifier.text,
                names: importClauseNamesOf(statement).imported,
            });
            continue;
        }

        if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
            imports.push({
                specifier: statement.moduleSpecifier.text,
                names: exportDeclarationNamesOf(statement),
            });
        }
    }

    return imports;
}

export function resolveTypeScriptImport(spec: ImportSpec, fileName: string): string[] {
    const resolution = ts.resolveModuleName(spec.specifier, fileName, compilerOptionsFor(fileName), ts.sys);
    const resolvedFileName = resolution.resolvedModule?.resolvedFileName;

    if (!resolvedFileName) {
        return [];
    }

    try {
        return [fs.realpathSync(resolvedFileName)];
    } catch {
        return [resolvedFileName];
    }
}
