import { useCallback, useMemo, useRef, useState } from "react";
import { carryOverPositions, layoutCardsOf, topLeftKeyOf, type ViewportState } from "../../../shared/canvas-layout";
import { isImporterKey, type CodeModel, type ImporterLink } from "../../../shared/code-objects";
import type { DocumentSnapshot, HostMessage } from "../../../shared/protocol";
import { useHostMessages } from "../../useHostMessages";
import { postToHost } from "../../vscode-api";
import BoardCanvas from "./BoardCanvas";
import CanvasToolbar from "./CanvasToolbar";
import {
    buildAllRelations,
    buildCanvasCards,
    buildCanvasFrames,
    focusKeysOf,
    relatedKeysOf,
    type FocusTarget,
} from "./canvas-cards";
import { useCardPositions } from "./useCardPositions";

type WorkspaceDocument = {
    languageSupported: boolean;
    text: string;
    model: CodeModel;
    dirtyKeys: Set<string>;
};

function documentFrom(languageSupported: boolean, snapshot: DocumentSnapshot): WorkspaceDocument {
    return {
        languageSupported,
        text: snapshot.text,
        model: snapshot.model,
        dirtyKeys: new Set(snapshot.dirtyKeys),
    };
}

export default function CodeWorkspace() {
    const [workspaceDocument, setWorkspaceDocument] = useState<WorkspaceDocument | null>(null);
    const [initialViewport, setInitialViewport] = useState<ViewportState | null>(null);
    const [importers, setImporters] = useState<ImporterLink[]>([]);
    const [indexing, setIndexing] = useState(true);
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [canvasFocus, setCanvasFocus] = useState<FocusTarget | null>(null);
    const [showAllRelations, setShowAllRelations] = useState(false);
    const documentRef = useRef<WorkspaceDocument | null>(null);
    const importersRef = useRef<ImporterLink[]>([]);
    const focusSeqRef = useRef(0);
    const cardPositions = useCardPositions();

    const focusCard = (key: string) => {
        focusSeqRef.current += 1;
        setCanvasFocus({ key, seq: focusSeqRef.current });
    };

    const applySnapshot = (snapshot: DocumentSnapshot) => {
        const previous = documentRef.current;
        if (!previous) {
            return;
        }

        const carried = carryOverPositions(previous, snapshot, cardPositions.currentPositions());
        const next = documentFrom(previous.languageSupported, snapshot);
        documentRef.current = next;
        setWorkspaceDocument(next);
        cardPositions.arrangeCards(layoutCardsOf(snapshot.model, importersRef.current), carried.positions);
    };

    const handleHostMessage = (message: HostMessage) => {
        switch (message.type) {
            case "init": {
                const next = documentFrom(message.languageSupported, message);
                documentRef.current = next;
                setWorkspaceDocument(next);
                setInitialViewport(message.layout.viewport);
                setSelectedKey(message.selectedKey);
                cardPositions.resetPositions(message.layout.positions);
                cardPositions.arrangeCards(layoutCardsOf(message.model, importersRef.current), {});
                break;
            }
            case "documentChanged":
                applySnapshot(message);
                break;
            case "externalLinks": {
                importersRef.current = message.importers;
                setImporters(message.importers);
                setIndexing(message.indexing);
                const current = documentRef.current;
                if (current) {
                    cardPositions.arrangeCards(layoutCardsOf(current.model, message.importers), {});
                }
                break;
            }
            case "focusObject":
                setSelectedKey(message.key);
                if (message.key) {
                    focusCard(message.key);
                }
                break;
            case "layoutReset": {
                const current = documentRef.current;
                if (!current) {
                    break;
                }
                const positions = cardPositions.rearrangeCards(layoutCardsOf(current.model, importersRef.current));
                const focusKey = selectedKey ?? topLeftKeyOf(positions);
                if (focusKey) {
                    focusCard(focusKey);
                }
                break;
            }
        }
    };

    useHostMessages(handleHostMessage);

    const model = workspaceDocument?.model ?? null;

    const cards = useMemo(() => (model ? buildCanvasCards(model, importers) : []), [model, importers]);
    const frames = useMemo(() => (model ? buildCanvasFrames(model) : []), [model]);
    const allRelations = useMemo(() => (model ? buildAllRelations(model, importers) : []), [model, importers]);
    const focusKeys = useMemo(() => {
        return model ? focusKeysOf(selectedKey, model) : new Set<string>();
    }, [model, selectedKey]);
    const relatedKeys = useMemo(() => relatedKeysOf(allRelations, focusKeys), [allRelations, focusKeys]);
    const visibleRelations = useMemo(() => {
        if (showAllRelations) {
            return allRelations;
        }
        return allRelations.filter((relation) => focusKeys.has(relation.from) || focusKeys.has(relation.to));
    }, [allRelations, focusKeys, showAllRelations]);

    const handleSelect = useCallback((key: string | null) => {
        setSelectedKey(key);
        postToHost({ type: "selectObject", key, focusEditor: false });
    }, []);

    const handleOpen = useCallback((key: string, alternate: boolean) => {
        const current = documentRef.current;
        if (!current) {
            return;
        }

        const codeExport = current.model.exports.find((item) => item.key === key);
        const targetKey = codeExport ? codeExport.targetKey : key;
        if (!targetKey) {
            return;
        }

        const object = current.model.objects.find((candidate) => candidate.key === targetKey);
        if (isImporterKey(targetKey) || object?.kind === "import") {
            postToHost({ type: "openLink", key: targetKey, inEditor: alternate });
            return;
        }

        setSelectedKey(targetKey);
        postToHost({ type: "selectObject", key: targetKey, focusEditor: true });
    }, []);

    if (!workspaceDocument) {
        return <div className="flex h-full items-center justify-center text-sm text-muted">Loading…</div>;
    }

    if (!workspaceDocument.languageSupported) {
        return (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">
                This language is not supported yet. Edit it in the text editor.
            </div>
        );
    }

    return (
        <BoardCanvas
            cards={cards}
            frames={frames}
            relations={visibleRelations}
            focusKeys={focusKeys}
            relatedKeys={relatedKeys}
            positions={cardPositions.positions}
            initialViewport={initialViewport}
            selectedKey={selectedKey}
            dirtyKeys={workspaceDocument.dirtyKeys}
            focusTarget={canvasFocus}
            toolbar={(
                <CanvasToolbar
                    showAllRelations={showAllRelations}
                    indexing={indexing}
                    onToggleRelations={() => setShowAllRelations((current) => !current)}
                    onRearrange={() => postToHost({ type: "rearrangeCanvas" })}
                />
            )}
            onSelect={handleSelect}
            onOpen={handleOpen}
            onMoveCards={cardPositions.moveCards}
        />
    );
}
