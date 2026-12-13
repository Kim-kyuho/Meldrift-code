import { useEffect, useRef, type PointerEvent } from "react";
import { createEditor } from "@meldrift/markdown-engine";

type MemoEditorProps = {
    cardKey: string;
    content: string;
    selectTitle: boolean;
    onChange: (key: string, markdown: string) => void;
};

const changeDelay = 300;
const blockContainerTags = new Set(["UL", "OL", "BLOCKQUOTE"]);

function selectRange(range: Range) {
    const selection = window.getSelection();
    if (!selection) {
        return;
    }

    selection.removeAllRanges();
    selection.addRange(range);
}

function placeCaretAtEnd(element: HTMLElement) {
    let container: Node = element;
    while (container.lastChild && !["BR", "HR"].includes(container.lastChild.nodeName)) {
        container = container.lastChild;
    }

    let offset = container.childNodes.length;
    if (container.nodeType === Node.TEXT_NODE) {
        offset = (container as Text).length;
    } else if (container.lastChild) {
        offset -= 1;
    }

    const range = document.createRange();
    range.setStart(container, offset);
    range.collapse(true);
    selectRange(range);
}

// 엔진은 블록 사이에 줄바꿈 글자를 넣는다. 메모는 공백을 그대로 보여 주므로(pre-wrap) 지우지 않으면 빈 줄로 보인다.
function removeBlockGaps(element: HTMLElement) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const gaps: Text[] = [];

    while (walker.nextNode()) {
        const text = walker.currentNode as Text;
        const parent = text.parentElement;
        if (parent && /^\n+$/.test(text.data) && (parent === element || blockContainerTags.has(parent.tagName))) {
            gaps.push(text);
        }
    }

    for (const gap of gaps) {
        gap.remove();
    }
}

function selectFirstHeading(element: HTMLElement): boolean {
    const heading = element.querySelector("h1, h2, h3, h4, h5, h6");
    if (!heading) {
        return false;
    }

    const range = document.createRange();
    range.selectNodeContents(heading);
    selectRange(range);
    return true;
}

export default function MemoEditor({ cardKey, content, selectTitle, onChange }: MemoEditorProps) {
    const elementRef = useRef<HTMLDivElement>(null);
    const cardKeyRef = useRef(cardKey);
    const onChangeRef = useRef(onChange);
    const initialRef = useRef({ content, selectTitle });

    useEffect(() => {
        cardKeyRef.current = cardKey;
        onChangeRef.current = onChange;
    });

    useEffect(() => {
        const element = elementRef.current;
        if (!element) {
            return;
        }

        let changeTimer: number | null = null;
        const editor = createEditor(element, {
            content: initialRef.current.content,
            onChange: () => {
                if (changeTimer !== null) {
                    window.clearTimeout(changeTimer);
                }
                changeTimer = window.setTimeout(sendChange, changeDelay);
            },
        });
        removeBlockGaps(element);
        let sentMarkdown = editor.getMarkdown();

        // 엔진이 불러오며 정리한 글은 사용자가 고친 내용이 아니므로, 처음 글과 다를 때만 보낸다.
        function sendChange() {
            changeTimer = null;
            const markdown = editor.getMarkdown();
            if (markdown === sentMarkdown) {
                return;
            }
            sentMarkdown = markdown;
            onChangeRef.current(cardKeyRef.current, markdown);
        }

        const focusTimer = window.setTimeout(() => {
            element.focus();
            if (!initialRef.current.selectTitle || !selectFirstHeading(element)) {
                placeCaretAtEnd(element);
            }
        }, 0);

        return () => {
            window.clearTimeout(focusTimer);
            if (changeTimer !== null) {
                window.clearTimeout(changeTimer);
                sendChange();
            }
            editor.destroy();
        };
    }, []);

    const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
        const element = elementRef.current;
        if (!element || (event.pointerType !== "touch" && event.pointerType !== "mouse")) {
            return;
        }

        if (document.activeElement !== element) {
            element.focus();
            placeCaretAtEnd(element);
        }
    };

    return <div ref={elementRef} className="memo-editor-content" onPointerUp={handlePointerUp} />;
}
