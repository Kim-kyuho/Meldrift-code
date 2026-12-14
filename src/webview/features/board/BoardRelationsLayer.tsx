import { memo, type ReactElement } from "react";
import type { CardRect } from "../../../shared/canvas-layout";
import type { CodeRelation, CodeRelationKind } from "../../../shared/code-objects";
import { getCornerLinkPath } from "./relation-path";
import { routeKeyOf, useRelationRoutes } from "./useRelationRoutes";

type BoardRelationsLayerProps = {
    relations: CodeRelation[];
    rects: Map<string, CardRect>;
    cardRects: Map<string, CardRect>;
    dragging: boolean;
    highlightKeys: Set<string>;
    blockingKeys: Set<string>;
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

// 모서리 연결선은 카드 밑에 그린다. 경로를 찾은 선은 선택하지 않은 카드(2) 위, 선택한 카드(3, 뒤에 그림) 밑에 그린다.
const cornerLinkLayer = 1;
const routedLineLayer = 3;

const layerClassName = "pointer-events-none absolute left-0 top-0 overflow-visible";

function BoardRelationsLayer({
    relations,
    rects,
    cardRects,
    dragging,
    highlightKeys,
    blockingKeys,
    width,
    height,
}: BoardRelationsLayerProps) {
    const routes = useRelationRoutes(relations, rects, cardRects, blockingKeys, dragging);
    const hasHighlight = highlightKeys.size > 0;
    const cornerLinks: ReactElement[] = [];
    const routedLines: ReactElement[] = [];

    for (const relation of relations) {
        const from = rects.get(relation.from);
        const to = rects.get(relation.to);
        if (!from || !to) {
            continue;
        }

        const isCornerLink = relation.kind === "attach";
        const path = isCornerLink ? getCornerLinkPath(from, to) : routes.get(routeKeyOf(relation));
        if (!path) {
            continue;
        }

        const style = relationStyles[relation.kind];
        const highlighted = highlightKeys.has(relation.from) || highlightKeys.has(relation.to);
        const points = path.map((point) => `${point.x},${point.y}`).join(" ");
        const line = (
            <polyline
                key={routeKeyOf(relation)}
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
        if (isCornerLink) {
            cornerLinks.push(line);
        } else {
            routedLines.push(line);
        }
    }

    return (
        <>
            <svg
                aria-hidden="true"
                className={layerClassName}
                width={width}
                height={height}
                style={{ zIndex: cornerLinkLayer }}
            >
                {cornerLinks}
            </svg>
            <svg
                aria-hidden="true"
                className={layerClassName}
                width={width}
                height={height}
                style={{ zIndex: routedLineLayer }}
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
                {routedLines}
            </svg>
        </>
    );
}

export default memo(BoardRelationsLayer);
