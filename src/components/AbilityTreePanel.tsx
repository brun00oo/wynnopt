import { useMemo, useState } from 'react';
import type { AbilityNode, AbilityTreeSolution } from '../engine/types';

interface AbilityTreePanelProps {
  nodes: AbilityNode[];
  solution: AbilityTreeSolution;
}

export function AbilityTreePanel({ nodes, solution }: AbilityTreePanelProps) {
  const [inspectedId, setInspectedId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'graph' | 'list'>('graph');

  const selectedSet = useMemo(
    () => new Set<number>(solution.selectedNodeIds),
    [solution.selectedNodeIds]
  );

  const byId = useMemo(
    () => new Map<number, AbilityNode>(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  // Compact row coordinates so there are no huge empty vertical gaps
  const { layoutNodes, edges, svgWidth, svgHeight } = useMemo(() => {
    const distinctRows = Array.from(new Set(nodes.map((n) => n.row))).sort((a, b) => a - b);
    const rowIndex = new Map<number, number>(distinctRows.map((r, idx) => [r, idx]));

    const colStep = 64;
    const rowStep = 44;
    const padX = 44;
    const padY = 30;

    const positioned = nodes.map((n) => ({
      node: n,
      cx: padX + n.col * colStep,
      cy: padY + (rowIndex.get(n.row) ?? 0) * rowStep,
      active: selectedSet.has(n.id),
    }));

    const posMap = new Map(positioned.map((p) => [p.node.id, p]));
    const edgeList: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      active: boolean;
    }> = [];

    for (const p of positioned) {
      for (const pid of p.node.parents) {
        const parent = posMap.get(pid);
        if (!parent) continue;
        edgeList.push({
          key: `${pid}-${p.node.id}`,
          x1: parent.cx,
          y1: parent.cy,
          x2: p.cx,
          y2: p.cy,
          active: p.active && parent.active,
        });
      }
    }

    return {
      layoutNodes: positioned,
      edges: edgeList,
      svgWidth: padX * 2 + 8 * colStep,
      svgHeight: padY * 2 + Math.max(1, distinctRows.length - 1) * rowStep,
    };
  }, [nodes, selectedSet]);

  const orderedSelectedNodes = useMemo(() => {
    return solution.selectedNodeIds
      .map((id) => byId.get(id))
      .filter((n): n is AbilityNode => Boolean(n))
      .sort((a, b) => a.row - b.row || a.col - b.col);
  }, [solution.selectedNodeIds, byId]);

  const inspectedNode = inspectedId !== null ? byId.get(inspectedId) ?? null : orderedSelectedNodes[0] ?? null;

  return (
    <section className="space-y-4">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">
            Ability tree ótima · Nível {solution.level}
          </h2>
          <p className="text-[13px] text-[var(--muted)]">
            Subgrafo conectado válido respeitando AP do nível, pré-requisitos, blockers e portões de arquétipo.
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewMode('graph')}
            className={`h-8 px-3 rounded-[var(--r-sm)] border text-[13px] font-medium cursor-pointer transition ${
              viewMode === 'graph'
                ? 'border-[var(--action)] bg-[var(--action-tint)] text-[var(--ink)]'
                : 'border-[var(--line)] bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Grafo
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`h-8 px-3 rounded-[var(--r-sm)] border text-[13px] font-medium cursor-pointer transition ${
              viewMode === 'list'
                ? 'border-[var(--action)] bg-[var(--action-tint)] text-[var(--ink)]'
                : 'border-[var(--line)] bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Lista ({orderedSelectedNodes.length})
          </button>
        </div>
      </div>

      {/* Tree Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--line)] rounded-[var(--r-lg)] bg-[var(--g-alt)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Ability points</div>
          <div className="mt-0.5 font-mono-num text-[20px] font-semibold text-[var(--ink)]">
            {solution.apUsed} / {solution.apBudget}
          </div>
          <div className="text-[13px] text-[var(--muted)]">
            {orderedSelectedNodes.length} nós ativos
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Arquétipo dominante</div>
          <div className="mt-0.5 text-[16px] font-semibold text-[var(--ink)]">
            {solution.dominantArchetype}
          </div>
          <div className="font-mono-num text-[13px] text-[var(--muted)] truncate">
            {Object.entries(solution.archetypeCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([a, c]) => `${a} ${c}`)
              .join(' · ') || 'Base'}
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Bônus de dano</div>
          <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[var(--ink)]">
            +{Math.round(solution.modifiers.spellMultBonus * 100)}% Spell · +{Math.round(solution.modifiers.meleeMultBonus * 100)}% Melee
          </div>
          <div className="font-mono-num text-[13px] text-[var(--muted)]">
            Custo {solution.modifiers.spellCostDelta <= 0 ? '' : '+'}{solution.modifiers.spellCostDelta.toFixed(1)}m
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Defesa e utilidade</div>
          <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[var(--ink)]">
            EHP ×{solution.modifiers.ehpMultFactor.toFixed(2)}
          </div>
          <div className="font-mono-num text-[13px] text-[var(--muted)]">
            Mana +{solution.modifiers.manaPerSecBonus.toFixed(1)}/s · +{solution.modifiers.walkSpeedBonus}% WS
          </div>
        </div>
      </div>

      {viewMode === 'graph' ? (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_290px] gap-4 items-start">
          {/* Scrollable Official 9-Column Tree Graph */}
          <div className="max-h-[540px] overflow-auto rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--g-alt)] p-3">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label={`Grafo da Ability Tree para ${solution.wynnClass} nível ${solution.level}`}
            >
              {/* Inactive edges first, active edges on top */}
              {edges
                .filter((e) => !e.active)
                .map((e) => (
                  <line
                    key={e.key}
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke="var(--line)"
                    strokeWidth={1.25}
                  />
                ))}
              {edges
                .filter((e) => e.active)
                .map((e) => (
                  <line
                    key={e.key}
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke="var(--action)"
                    strokeWidth={2.25}
                  />
                ))}

              {/* Nodes */}
              {layoutNodes.map(({ node, cx, cy, active }) => {
                const isInspected = inspectedNode?.id === node.id;
                const isKeystone = node.cost >= 2 || node.id === 0;
                const r = isKeystone ? 11 : 8;
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    onClick={() => setInspectedId(node.id)}
                    onMouseEnter={() => setInspectedId(node.id)}
                  >
                    {isKeystone ? (
                      <polygon
                        points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
                        fill={active ? 'var(--action)' : 'var(--g-elev)'}
                        stroke={isInspected ? 'var(--ink)' : active ? 'var(--action)' : 'var(--line-strong)'}
                        strokeWidth={isInspected ? 2.2 : 1.4}
                      />
                    ) : (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={active ? 'var(--action)' : 'var(--g-elev)'}
                        stroke={isInspected ? 'var(--ink)' : active ? 'var(--action)' : 'var(--line-strong)'}
                        strokeWidth={isInspected ? 2.2 : 1.4}
                      />
                    )}
                    {active && (
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fill="var(--action-ink)"
                        fontSize={9}
                        fontWeight={700}
                        fontFamily="IBM Plex Mono, monospace"
                        pointerEvents="none"
                      >
                        {node.cost}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Node Inspector */}
          <div className="rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--g-alt)] p-4 space-y-3">
            {inspectedNode ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: selectedSet.has(inspectedNode.id)
                            ? 'var(--action)'
                            : 'var(--muted)',
                        }}
                      />
                      <span>
                        {selectedSet.has(inspectedNode.id) ? 'Ativo na árvore' : 'Não selecionado'}
                      </span>
                    </div>
                    <h3 className="mt-1 text-[16px] font-semibold text-[var(--ink)]">
                      {inspectedNode.name}
                    </h3>
                  </div>
                  <span className="font-mono-num text-[13px] font-semibold text-[var(--ink)] border border-[var(--line-strong)] rounded-[var(--r-sm)] px-2 py-0.5">
                    {inspectedNode.cost} AP
                  </span>
                </div>

                {(inspectedNode.archetype || inspectedNode.archetypeReq) && (
                  <div className="flex flex-wrap gap-2 text-[13px] text-[var(--ink-secondary)]">
                    {inspectedNode.archetype && <span>Arquétipo: {inspectedNode.archetype}</span>}
                    {inspectedNode.archetypeReq ? (
                      <span className="font-mono-num text-[var(--muted)]">
                        (Req. {inspectedNode.archetypeReq})
                      </span>
                    ) : null}
                  </div>
                )}

                <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)] border-t border-[var(--line)] pt-3">
                  {inspectedNode.desc || 'Nó de conexão / melhoria de habilidade.'}
                </p>

                {inspectedNode.blockers.length > 0 && (
                  <div className="text-[13px] text-[var(--muted)] border-t border-[var(--line)] pt-2">
                    Incompatível com:{' '}
                    {inspectedNode.blockers
                      .map((bid) => byId.get(bid)?.name || `#${bid}`)
                      .join(', ')}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[13px] text-[var(--muted)]">
                Passe o mouse ou clique em qualquer nó do grafo para ver os detalhes.
              </p>
            )}
          </div>
        </div>
      ) : (
        /* Step-by-step ordered list of unlocked nodes */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-[var(--line)] border border-[var(--line)] rounded-[var(--r-lg)] overflow-hidden">
          {orderedSelectedNodes.map((node, idx) => (
            <div key={node.id} className="bg-[var(--g-alt)] p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono-num text-[13px] text-[var(--muted)]">
                    #{idx + 1} {node.archetype ? `· ${node.archetype}` : ''}
                  </div>
                  <div className="text-[14px] font-semibold text-[var(--ink)] truncate">
                    {node.name}
                  </div>
                </div>
                <span className="font-mono-num text-[13px] text-[var(--action)] font-semibold shrink-0">
                  {node.cost} AP
                </span>
              </div>
              <p className="text-[13px] text-[var(--muted)] line-clamp-2">
                {node.desc || 'Desbloqueio de árvore.'}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
