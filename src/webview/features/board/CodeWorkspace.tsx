import { useCallback, useMemo, useRef, useState } from "react";
import {
    carryOverPositions,
    layoutCardsOf,
    topLeftKeyOf,
    type CardPosition,
    type CardRect,
    type ViewportState,
} from "../../../shared/canvas-layout";
import { isImporterKey, type CanvasKind, type CodeModel, type ImporterLink } from "../../../shared/code-objects";
import type { DocumentSnapshot, HostMessage, RenamedKey } from "../../../shared/protocol";
import { useHostMessages } from "../../useHostMessages";
import { postToHost } from "../../vscode-api";
import { attachTargetOf } from "../markdown/corner-links";
import type { MarkdownEditing } from "../markdown/MarkdownCard";
import MarkdownToolbar from "../markdown/MarkdownToolbar";
import SectionOrderPanel from "../markdown/SectionOrderPanel";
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
import { useCardSizes } from "./useCardSizes";

type WorkspaceDocument = {
    languageSupported: boolean;
    canvasKind: CanvasKind;
    text: string;
    model: CodeModel;
    dirtyKeys: Set<string>;
};

type EditingCard = {
    key: string;
    selectTitle: boolean;
};

function documentFrom(languageSupported: boolean, canvasKind: CanvasKind, snapshot: DocumentSnapshot): WorkspaceDocument {
    return {
        languageSupported,
        canvasKind,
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
    const [editing, setEditing] = useState<EditingCard | null>(null);
    const [orderOpen, setOrderOpen] = useState(false);
    const documentRef = useRef<WorkspaceDocument | null>(null);
    const importersRef = useRef<ImporterLink[]>([]);
    const focusSeqRef = useRef(0);
    const cardPositions = useCardPositions();
    const cardSizes = useCardSizes();

    const focusCard = (key: string) => {
        focusSeqRef.current += 1;
        setCanvasFocus({ key, seq: focusSeqRef.current });
    };

    const applySnapshot = (snapshot: DocumentSnapshot, renamedKey: RenamedKey | null) => {
        const previous = documentRef.current;
        if (!previous) {
            return;
        }

        const knownRenames = renamedKey?.to ? { [renamedKey.from]: renamedKey.to } : {};
        const carried = carryOverPositions(previous, snapshot, cardPositions.currentPositions(), knownRenames);
        const sizes = cardSizes.carrySizes(carried.renamed, carried.cleared);

        const next = documentFrom(previous.languageSupported, previous.canvasKind, snapshot);
        documentRef.current = next;
        setWorkspaceDocument(next);
        cardPositions.arrangeCards(
            layoutCardsOf(snapshot.model, importersRef.current, sizes),
            carried.positions,
            carried.cleared,
        );

        const nextKeys = new Set(snapshot.model.objects.map((object) => object.key));
        const renamedKeyOf = (key: string) => (renamedKey?.from === key ? renamedKey.to : key);
        if (renamedKey) {
            setSelectedKey((current) => (current ? renamedKeyOf(current) : current));
        }
        setEditing((current) => {
            const key = current ? renamedKeyOf(current.key) : null;
            if (!current || key === current.key) {
                return current && nextKeys.has(current.key) ? current : null;
            }
            return key && nextKeys.has(key) ? { ...current, key } : null;
        });
    };

    const handleHostMessage = (message: HostMessage) => {
        switch (message.type) {
            case "init": {
                const next = documentFrom(message.languageSupported, message.canvasKind, message);
                documentRef.current = next;
                setWorkspaceDocument(next);
                setInitialViewport(message.layout.viewport);
                setSelectedKey(message.selectedKey);
                cardSizes.resetSizes(message.layout.sizes);
                cardPositions.resetPositions(message.layout.positions);
                cardPositions.arrangeCards(layoutCardsOf(message.model, importersRef.current, message.layout.sizes), {});
                break;
            }
            case "documentChanged":
                applySnapshot(message, message.renamedKey);
                break;
            case "externalLinks": {
                importersRef.current = message.importers;
                setImporters(message.importers);
                setIndexing(message.indexing);
                const current = documentRef.current;
                if (current) {
                    cardPositions.arrangeCards(layoutCardsOf(current.model, message.importers, cardSizes.currentSizes()), {});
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
                const positions = cardPositions.rearrangeCards(
                    layoutCardsOf(current.model, importersRef.current, cardSizes.currentSizes()),
                );
                const focusKey = selectedKey ?? topLeftKeyOf(positions);
                if (focusKey) {
                    focusCard(focusKey);
                }
                break;
            }
            case "editObject":
                setSelectedKey(message.key);
                setEditing({ key: message.key, selectTitle: true });
                focusCard(message.key);
                break;
        }
    };

    useHostMessages(handleHostMessage);

    const model = workspaceDocument?.model ?? null;
    const isMarkdown = workspaceDocument?.canvasKind === "markdown";

    const cards = useMemo(() => {
        return model ? buildCanvasCards(model, importers, cardSizes.sizes) : [];
    }, [model, importers, cardSizes.sizes]);
    const frames = useMemo(() => (model ? buildCanvasFrames(model) : []), [model]);
    const allRelations = useMemo(() => (model ? buildAllRelations(model, importers) : []), [model, importers]);
    const focusKeys = useMemo(() => {
        return model ? focusKeysOf(selectedKey, model) : new Set<string>();
    }, [model, selectedKey]);
    const relatedKeys = useMemo(() => relatedKeysOf(allRelations, focusKeys), [allRelations, focusKeys]);
    const visibleRelations = useMemo(() => {
        if (showAllRelations || isMarkdown) {
            return allRelations;
        }
        return allRelations.filter((relation) => focusKeys.has(relation.from) || focusKeys.has(relation.to));
    }, [allRelations, focusKeys, showAllRelations, isMarkdown]);

    const handleSelect = useCallback((key: string | null) => {
        setSelectedKey(key);
        setEditing((current) => (current && current.key !== key ? null : current));
        postToHost({ type: "selectObject", key, focusEditor: false });
    }, []);

    const handleFocusSection = useCallback((key: string) => {
        handleSelect(key);
        focusCard(key);
    }, [handleSelect]);

    const markdownEditing = useMemo((): MarkdownEditing | null => {
        if (!isMarkdown) {
            return null;
        }

        return {
            editingKey: editing?.key ?? null,
            selectTitle: editing?.selectTitle ?? false,
            onStartEdit: (key) => {
                handleSelect(key);
                setEditing({ key, selectTitle: false });
            },
            onEditChange: (key, markdown) => postToHost({ type: "editSection", key, markdown }),
            onAttachmentChange: (key, content) => postToHost({ type: "editAttachment", key, content }),
            onEndEdit: () => setEditing(null),
            onDelete: (key) => postToHost({ type: "deleteObject", key }),
        };
    }, [isMarkdown, editing, handleSelect]);

    const { currentPositions, moveCards } = cardPositions;
    const { resizeCards } = cardSizes;
    const handleResizeCard = useCallback((key: string, rect: CardRect) => {
        const position = currentPositions()[key];
        if (!position || position.x !== rect.x || position.y !== rect.y) {
            moveCards({ [key]: { x: rect.x, y: rect.y } });
        }
        resizeCards({ [key]: { width: rect.width, height: rect.height } });
    }, [currentPositions, moveCards, resizeCards]);

    const handleMoveCards = useCallback((updates: Record<string, CardPosition>) => {
        moveCards(updates);

        const keys = Object.keys(updates);
        if (!model || !isMarkdown || keys.length !== 1) {
            return;
        }

        const toKey = attachTargetOf(cards, currentPositions(), model.relations, keys[0]);
        if (toKey) {
            postToHost({ type: "moveAttachment", key: keys[0], toKey });
        }
    }, [cards, model, isMarkdown, currentPositions, moveCards]);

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
            markdownEditing={markdownEditing}
            showRegions={!isMarkdown}
            toolbar={isMarkdown ? (
                <>
                    <MarkdownToolbar
                        canDelete={selectedKey !== null}
                        orderOpen={orderOpen}
                        onCreate={() => postToHost({ type: "createSection", afterKey: selectedKey })}
                        onCreateAttachment={(kind) => postToHost({ type: "createAttachment", afterKey: selectedKey, kind })}
                        onDelete={() => {
                            if (selectedKey) {
                                postToHost({ type: "deleteObject", key: selectedKey });
                            }
                        }}
                        onToggleOrder={() => setOrderOpen((current) => !current)}
                        onRearrange={() => postToHost({ type: "rearrangeCanvas" })}
                    />
                    {orderOpen && (
                        <SectionOrderPanel
                            objects={workspaceDocument.model.objects}
                            selectedKey={selectedKey}
                            onReorder={(keys) => postToHost({ type: "reorderSections", keys })}
                            onFocusSection={handleFocusSection}
                            onClose={() => setOrderOpen(false)}
                        />
                    )}
                </>
            ) : (
                <CanvasToolbar
                    showAllRelations={showAllRelations}
                    indexing={indexing}
                    onToggleRelations={() => setShowAllRelations((current) => !current)}
                    onRearrange={() => postToHost({ type: "rearrangeCanvas" })}
                />
            )}
            onSelect={handleSelect}
            onOpen={handleOpen}
            onMoveCards={handleMoveCards}
            onResizeCard={handleResizeCard}
        />
    );
}
