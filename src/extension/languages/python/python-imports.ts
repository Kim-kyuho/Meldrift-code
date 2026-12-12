import type { ImportSpec } from "../language-adapter";
import { parsePython, pythonImportSpecsOf } from "./python-source";

export function readPythonImports(text: string, fileName: string): ImportSpec[] {
    return pythonImportSpecsOf(parsePython(text, fileName));
}

export function readPythonImportSpecifiers(text: string, fileName: string): string[] {
    return readPythonImports(text, fileName).map((spec) => spec.specifier);
}
