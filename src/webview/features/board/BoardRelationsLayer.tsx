import { memo } from "react";
import type { CardRect } from "../../../shared/canvas-layout";
import type { CodeRelation, CodeRelationKind } from "../../../shared/code-objects";
import { getCornerLinkPath, getRelationPath } from "./relation-path";

type BoardRelationsLayerProps = {
    relations: CodeRelation[];
    rects: Map<string, CardRect>;
    highlightKeys: Set<string>;
    width: number;
    height: number;
};

type RelationStyle = {
    color: string;
    width: number;
    dash?: string;
};

export const relationStyles: Record<CodeRelationKind, RelationStyle> = {
    call: { color: "#64748b", width: 1.5 },
    read: { color: "#0284c7", width: 1.5, dash: "5 4" },
    write: { color: "#0284c7", width: 1.5 },
    type: { color: "#a16207", width: 1.5, dash: "2 3" },
    import: { color: "#94a3b8", width: 1.25, dash: "5 4" },
    export: { color: "#10b981", width: 1.25, dash: "5 4" },
    trigger: { color: "#f97316", width: 2 },
    attach: { color: "#737373", width: 1.5, dash: "6 4" },
};

const relationKinds = Object.keys(relationStyles) as CodeRelationKind[];

const markerIdOf = (kind: CodeRelationKind) => `relation-arrow-${kind}`;

function BoardRelationsLayer({ relations, rects, highlightKeys, width, height }: BoardRelationsLayerProps) {
    const hasHighlight = highlightKeys.size > 0;

    return (
        <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={width}
            height={height}
            style={{ zIndex: 1 }}
        >
            <defs>
                {relationKinds.map((kind) => (
                    <marker
                        key={kind}
                        id={markerIdOf(kind)}
                        viewBox="0 0 8 8"
                        refX={7}
                        refY={4}
                        markerWidth={7}
                        markerHeight={7}
                        orient="auto-start-reverse"
                    >
                        <path d="M0,0 L8,4 L0,8 z" fill={relationStyles[kind].color} />
                    </marker>
                ))}
            </defs>
            {relations.map((relation) => {
                const from = rects.get(relation.from);
                const to = rects.get(relation.to);
                if (!from || !to) {
                    return null;
                }

                const isCornerLink = relation.kind === "attach";
                const path = isCornerLink ? getCornerLinkPath(from, to) : getRelationPath(from, to);
                if (!path) {
                    return null;
                }

                const style = relationStyles[relation.kind];
                const highlighted = highlightKeys.has(relation.from) || highlightKeys.has(relation.to);
                const points = path.map((point) => `${point.x},${point.y}`).join(" ");

                return (
                    <polyline
                        key={`${relation.from}->${relation.to}:${relation.kind}`}
                        points={points}
                        fill="none"
                        stroke={style.color}
                        strokeWidth={style.width}
                        strokeDasharray={style.dash}
                        strokeLinejoin="round"
                        strokeOpacity={hasHighlight && !highlighted ? 0.2 : 1}
                        markerEnd={isCornerLink ? undefined : `url(#${markerIdOf(relation.kind)})`}
                    />
                );
            })}
        </svg>
    );
}

export default memo(BoardRelationsLayer);
