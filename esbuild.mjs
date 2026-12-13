import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";

const watch = process.argv.includes("--watch");
const production = !watch;

const wasmFiles = [
    "node_modules/web-tree-sitter/web-tree-sitter.wasm",
    "node_modules/tree-sitter-java/tree-sitter-java.wasm",
    "node_modules/tree-sitter-c-sharp/tree-sitter-c_sharp.wasm",
    "node_modules/tree-sitter-python/tree-sitter-python.wasm",
];

function copyWasmFiles() {
    fs.mkdirSync("dist/grammars", { recursive: true });
    for (const file of wasmFiles) {
        fs.copyFileSync(file, path.join("dist/grammars", path.basename(file)));
    }
}

const extensionOptions = {
    entryPoints: ["src/extension/extension.ts"],
    outfile: "dist/extension.js",
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node20",
    external: ["vscode"],
    alias: {
        "web-tree-sitter": "./node_modules/web-tree-sitter/web-tree-sitter.cjs",
    },
    sourcemap: true,
    minify: production,
    logLevel: "info",
};

const webviewOptions = {
    entryPoints: ["src/webview/main.tsx"],
    outdir: "dist/webview",
    entryNames: "webview",
    chunkNames: "chunks/[name]-[hash]",
    bundle: true,
    splitting: true,
    platform: "browser",
    format: "esm",
    target: "es2022",
    jsx: "automatic",
    sourcemap: true,
    minify: production,
    define: {
        "process.env.NODE_ENV": JSON.stringify(production ? "production" : "development"),
    },
    logLevel: "info",
};

copyWasmFiles();
fs.rmSync("dist/webview/chunks", { recursive: true, force: true });

if (watch) {
    const contexts = await Promise.all([
        esbuild.context(extensionOptions),
        esbuild.context(webviewOptions),
    ]);
    await Promise.all(contexts.map((context) => context.watch()));
} else {
    await Promise.all([
        esbuild.build(extensionOptions),
        esbuild.build(webviewOptions),
    ]);
}
