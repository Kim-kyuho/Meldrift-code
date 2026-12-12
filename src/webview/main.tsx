import { createRoot } from "react-dom/client";
import CodeWorkspace from "./features/board/CodeWorkspace";

const container = document.getElementById("root");

if (container) {
    createRoot(container).render(<CodeWorkspace />);
}
