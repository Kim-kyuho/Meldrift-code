import { useEffect, useRef } from "react";
import type { HostMessage } from "../shared/protocol";
import { postToHost } from "./vscode-api";

export function useHostMessages(onMessage: (message: HostMessage) => void) {
    const handlerRef = useRef(onMessage);

    useEffect(() => {
        handlerRef.current = onMessage;
    });

    useEffect(() => {
        const handleMessage = (event: MessageEvent<HostMessage>) => {
            handlerRef.current(event.data);
        };

        window.addEventListener("message", handleMessage);
        postToHost({ type: "ready" });

        return () => window.removeEventListener("message", handleMessage);
    }, []);
}
