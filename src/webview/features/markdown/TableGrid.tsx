import { useEffect, useMemo, useRef } from "react";
import { createTable, type Table } from "@meldrift/table-engine";
import type { MarkdownTableAlign } from "../../../shared/code-objects";
import { tableContentOf, tableSourceOf, type TableContent } from "./table-source";

type TableGridProps = {
    content: TableContent;
    editing: boolean;
    onChange: (content: TableContent) => void;
};

// Meldrift TableGrid에서 터치 셀 선택 보완을 뺀 것.
export default function TableGrid({ content, editing, onChange }: TableGridProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const tableRef = useRef<Table | null>(null);
    const table = useMemo(() => tableSourceOf(content), [content]);
    const initialRef = useRef({ source: table.source, editing });
    const alignsRef = useRef<Map<string, MarkdownTableAlign>>(table.aligns);
    const editingRef = useRef(editing);
    const onChangeRef = useRef(onChange);

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }

        const created = createTable(container, {
            source: initialRef.current.source,
            editable: initialRef.current.editing,
            markdown: true,
            onChange: (next) => onChangeRef.current(tableContentOf(next, alignsRef.current)),
        });
        tableRef.current = created;

        // 셀을 고르거나 고치는 중의 Esc는 셀 선택만 푼다. 고른 셀이 없을 때의 Esc는 카드로 넘어가 편집을 끝낸다.
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || event.isComposing || !created.model.getSelection()) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            created.model.clearSelection();
        };
        container.addEventListener("keydown", handleEscape, true);

        return () => {
            container.removeEventListener("keydown", handleEscape, true);
            created.destroy();
            tableRef.current = null;
        };
    }, []);

    useEffect(() => {
        editingRef.current = editing;
        tableRef.current?.setEditable(editing);
    }, [editing]);

    // 편집하는 동안에는 밖의 변경을 넣지 않는다. 편집을 끝내면 파일 내용으로 다시 그린다.
    useEffect(() => {
        if (editingRef.current) {
            return;
        }
        alignsRef.current = table.aligns;
        tableRef.current?.setSource(table.source);
    }, [table, editing]);

    return <div ref={containerRef} className="h-full" />;
}
