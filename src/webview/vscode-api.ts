import type { WebviewMessage } from "../shared/protocol";

type VsCodeApi = {
    postMessage(message: unknown): void;
};

declare global {
    function acquireVsCodeApi(): VsCodeApi;
}

const vscodeApi: VsCodeApi | null = typeof acquireVsCodeApi === "function" ? acquireVsCodeApi() : null;

export function postToHost(message: WebviewMessage) {
    vscodeApi?.postMessage(message);
}
