import { Modal } from './Modal';
import { useEffect, useMemo, useState } from 'react';
import { getAbilityPointBudget } from '../engine/abilityTree';
import type { AbilityNode, AbilityTreeSolution } from '../engine/types';

interface AbilityTreePanelProps {
  nodes: AbilityNode[];
  solution: AbilityTreeSolution;
}

function formatSignedPct(val: number): string {
  const pct = Math.round(val * 100);
  return `${pct >= 0 ? '+' : ''}${pct}%`;
}

function cleanNodeDesc(desc: string): string {
  return desc
    .replace(/&emsp;|&ensp;|&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function AbilityTreePanel({ nodes, solution }: AbilityTreePanelProps) {
  const [inspectOpen, setInspectOpen] = useState(false);
  const inspect = (id: number) => {
    setInspectedId(id);
    if (matchMedia('(max-width:1199px)').matches) setInspectOpen(true);
  };
  const [simLevel, setSimLevel] = useState<number>(solution.level);
  const [inspectedId, setInspectedId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'timeline' | 'graph'>('timeline');

  // Sync scrubber when target level or class changes
  useEffect(() => {
    setSimLevel(solution.level);
    setInspectedId(null);
  }, [solution.level, solution.wynnClass, solution.selectedNodeIds]);

  const byId = useMemo(() => new Map<number, AbilityNode>(nodes.map((n) => [n.id, n])), [nodes]);

  // Active nodes at the simulated level (monotonic prefix of unlockOrder)
  const { activeAtSimLevel, stepByNodeId, newestStep } = useMemo(() => {
    const active = new Set<number>();
    const byNode = new Map<number, (typeof solution.unlockOrder)[number]>();
    let latest: (typeof solution.unlockOrder)[number] | null = null;

    for (const s of solution.unlockOrder) {
      byNode.set(s.nodeId, s);
      if (s.unlockLevel <= simLevel) {
        active.add(s.nodeId);
        latest = s;
      }
    }
    return { activeAtSimLevel: active, stepByNodeId: byNode, newestStep: latest };
  }, [solution.unlockOrder, simLevel]);

  const fullTargetSet = useMemo(() => new Set<number>(solution.selectedNodeIds), [solution.selectedNodeIds]);

  const simApSpent = useMemo(() => {
    let sum = 0;
    for (const id of activeAtSimLevel) {
      sum += byId.get(id)?.cost ?? 1;
    }
    return sum;
  }, [activeAtSimLevel, byId]);

  const simApBudget = getAbilityPointBudget(simLevel);

  // Compact row coordinates for official 9-column Wynncraft tree + archetype column headers
  const { layoutNodes, edges, svgWidth, svgHeight, archHeaders } = useMemo(() => {
    const distinctRows = Array.from(new Set(nodes.map((n) => n.row))).sort((a, b) => a - b);
    const rowIndex = new Map<number, number>(distinctRows.map((r, idx) => [r, idx]));

    const colStep = 64;
    const rowStep = 44;
    const padX = 44;
    const padTop = 44;
    const padBottom = 30;

    // Compute average X column per archetype to place clean header labels at top of graph
    const archCols = new Map<string, number[]>();
    for (const n of nodes) {
      if (!n.archetype) continue;
      const list = archCols.get(n.archetype) || [];
      list.push(n.col);
      archCols.set(n.archetype, list);
    }
    const headers = Array.from(archCols.entries())
      .map(([name, cols]) => ({
        name,
        avgCol: cols.reduce((s, c) => s + c, 0) / cols.length,
      }))
      .sort((a, b) => a.avgCol - b.avgCol)
      .map((h, idx, arr) => ({
        name: h.name,
        x:
          arr.length === 3
            ? padX + (idx === 0 ? 1.5 : idx === 1 ? 4 : 6.5) * colStep
            : padX + h.avgCol * colStep,
      }));

    const positioned = nodes.map((n) => ({
      node: n,
      cx: padX + n.col * colStep,
      cy: padTop + (rowIndex.get(n.row) ?? 0) * rowStep,
      activeNow: activeAtSimLevel.has(n.id),
      inFinalTree: fullTargetSet.has(n.id),
      stepInfo: stepByNodeId.get(n.id),
    }));

    const posMap = new Map(positioned.map((p) => [p.node.id, p]));
    const edgeList: Array<{
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      activeNow: boolean;
      inFinalTree: boolean;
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
          activeNow: p.activeNow && parent.activeNow,
          inFinalTree: p.inFinalTree && parent.inFinalTree,
        });
      }
    }

    return {
      layoutNodes: positioned,
      edges: edgeList,
      svgWidth: padX * 2 + 8 * colStep,
      svgHeight: padTop + padBottom + Math.max(1, distinctRows.length - 1) * rowStep,
      archHeaders: headers,
    };
  }, [nodes, activeAtSimLevel, fullTargetSet, stepByNodeId]);

  const inspectedNode =
    inspectedId !== null
      ? (byId.get(inspectedId) ?? null)
      : newestStep
        ? (byId.get(newestStep.nodeId) ?? null)
        : (nodes[0] ?? null);

  const inspectedStep = inspectedNode ? stepByNodeId.get(inspectedNode.id) : undefined;

  const inspector = (
    <NodeInspector
      node={inspectedNode}
      step={inspectedStep}
      activeNow={inspectedNode ? activeAtSimLevel.has(inspectedNode.id) : false}
      byId={byId}
    />
  );
  return (
    <section className="space-y-5">
      {inspectOpen && (
        <Modal label="Detalhes da habilidade" onClose={() => setInspectOpen(false)}>
          {inspector}
        </Modal>
      )}
      {/* Header + View Switcher */}
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--line)] pb-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[var(--ink)]">
            Progressão até o nível {solution.level}
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">
            Selecione uma habilidade para ver o custo e os pré-requisitos.
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={viewMode === 'timeline'}
            onClick={() => setViewMode('timeline')}
            className={`h-8 px-3 rounded-[var(--r-sm)] border text-[13px] font-medium cursor-pointer transition ${
              viewMode === 'timeline'
                ? 'border-[var(--action)] bg-[var(--action-tint)] text-[var(--ink)]'
                : 'border-[var(--line)] bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Por nível ({solution.unlockOrder.length})
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'graph'}
            onClick={() => setViewMode('graph')}
            className={`h-8 px-3 rounded-[var(--r-sm)] border text-[13px] font-medium cursor-pointer transition ${
              viewMode === 'graph'
                ? 'border-[var(--action)] bg-[var(--action-tint)] text-[var(--ink)]'
                : 'border-[var(--line)] bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Ver árvore
          </button>
        </div>
      </div>

      {/* Tree Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--line)] rounded-[var(--r-lg)] bg-[var(--g-alt)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Pontos no nível {simLevel}</div>
          <div className="mt-0.5 font-mono-num text-[22px] font-semibold text-[var(--ink)]">
            {simApSpent} / {simApBudget}
          </div>
          <div className="text-[13px] text-[var(--muted)]">
            {activeAtSimLevel.size} de {solution.unlockOrder.length} nós
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Arquétipo dominante</div>
          <div className="mt-0.5 text-[16px] font-semibold text-[var(--ink)]">
            {solution.dominantArchetype}
          </div>
          <div className="font-mono-num text-[13px] text-[var(--muted)] break-words">
            {Object.entries(solution.archetypeCounts)
              .sort((a, b) => b[1] - a[1])
              .map(([a, c]) => `${a} ${c}`)
              .join(' · ') || 'Base'}
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Impacto no dano</div>
          <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[var(--ink)]">
            {formatSignedPct(solution.modifiers.spellMultBonus)} Spell ·{' '}
            {formatSignedPct(solution.modifiers.meleeMultBonus)} Melee
          </div>
          <div className="font-mono-num text-[13px] text-[var(--muted)]">
            Custo {solution.modifiers.spellCostDelta <= 0 ? '' : '+'}
            {solution.modifiers.spellCostDelta.toFixed(1)}m
          </div>
        </div>

        <div className="p-3.5">
          <div className="text-[13px] text-[var(--muted)]">Sobrevivência e mana</div>
          <div className="mt-0.5 font-mono-num text-[16px] font-semibold text-[var(--ink)]">
            EHP ×{solution.modifiers.ehpMultFactor.toFixed(2)}
          </div>
          <div className="font-mono-num text-[13px] text-[var(--muted)]">
            Mana +{solution.modifiers.manaPerSecBonus.toFixed(1)}/s · +{solution.modifiers.walkSpeedBonus}% WS
          </div>
        </div>
      </div>

      {/* Interactive Level Progression Scrubber */}
      <div className="rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--g-alt)] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
          <label htmlFor="atree-sim-level" className="font-medium text-[var(--ink)]">
            Simular nível
          </label>
          <span className="font-mono-num text-[var(--ink)]">
            Nível <strong>{simLevel}</strong> · {simApSpent}/{simApBudget} AP
            {newestStep && <span className="text-[var(--muted)]"> · Último nó: {newestStep.nodeName}</span>}
          </span>
        </div>
        <input
          id="atree-sim-level"
          type="range"
          min={1}
          max={solution.level}
          value={simLevel}
          onChange={(e) => {
            setSimLevel(Number(e.target.value));
            setInspectedId(null);
          }}
          className="w-full cursor-pointer"
        />
        <div className="flex justify-between font-mono-num text-[13px] text-[var(--muted)]">
          <span>Lv. 1 (1 AP)</span>
          <span>Lv. {Math.max(1, Math.round(solution.level / 2))}</span>
          <span>
            Lv. {solution.level} ({solution.apBudget} AP)
          </span>
        </div>
      </div>

      {viewMode === 'timeline' ? (
        <div className="tree-layout">
          {/* Exact Level-by-Level Table */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="atree-timeline-caption"
            className="table-wrapper !max-h-[560px]"
          >
            <table className="pareto-table timeline">
              <caption id="atree-timeline-caption" className="sr-only">
                Ordem exata de desbloqueio da Ability Tree por nível
              </caption>
              <thead>
                <tr>
                  <th scope="col">Nível</th>
                  <th scope="col">Nó para pegar</th>
                  <th scope="col">Arquétipo</th>
                  <th scope="col">Custo</th>
                  <th scope="col">AP usado</th>
                </tr>
              </thead>
              <tbody>
                {solution.unlockOrder.map((step) => {
                  const isUnlockedAtSim = step.unlockLevel <= simLevel;
                  const isInspected = inspectedNode?.id === step.nodeId;
                  return (
                    <tr
                      key={step.nodeId}
                      data-active={isInspected}
                      onClick={() => {
                        inspect(step.nodeId);
                        setSimLevel(step.unlockLevel);
                      }}
                      style={{ opacity: isUnlockedAtSim ? 1 : 0.72 }}
                    >
                      <td data-label="Nível" className="font-mono-num font-semibold text-[var(--ink)]">
                        Lv. {step.unlockLevel}
                      </td>
                      <td data-label="Nó para pegar" className="font-medium text-[var(--ink)]">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block h-2 w-2 rounded-full"
                            style={{
                              backgroundColor: isUnlockedAtSim ? 'var(--action)' : 'var(--muted)',
                            }}
                          />
                          <button className="text-left" aria-pressed={isInspected}>
                            {step.nodeName}
                          </button>
                          {step.savedApFromPrev && (
                            <span className="text-[12px] text-[var(--muted)]">(guarda 1 AP)</span>
                          )}
                        </span>
                      </td>
                      <td data-label="Arquétipo" className="text-[var(--muted)]">
                        {step.archetype || 'Base'}
                      </td>
                      <td data-label="Custo" className="font-mono-num text-[var(--ink-secondary)]">
                        {step.cost} AP
                      </td>
                      <td data-label="AP usado" className="font-mono-num text-[var(--muted)]">
                        {step.apSpentAfter}/{step.apBudgetAtLevel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Node Inspector */}
          {inspector}
        </div>
      ) : (
        <div className="tree-layout">
          {/* Official 9-Column Interactive Graph */}
          <div className="max-h-[560px] overflow-auto rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--g-alt)] p-3">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full min-w-[420px] h-auto select-none"
              role="group"
              aria-label={`Grafo da Ability Tree para ${solution.wynnClass} nível ${simLevel}`}
            >
              {/* Archetype Column Headers */}
              {archHeaders.map((h) => (
                <text
                  key={h.name}
                  x={h.x}
                  y={18}
                  textAnchor="middle"
                  fill={h.name === solution.dominantArchetype ? 'var(--action)' : 'var(--muted)'}
                  fontSize={12}
                  fontWeight={600}
                  fontFamily="IBM Plex Sans, sans-serif"
                >
                  {h.name}
                </text>
              ))}

              {edges
                .filter((e) => !e.activeNow && !e.inFinalTree)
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
                .filter((e) => !e.activeNow && e.inFinalTree)
                .map((e) => (
                  <line
                    key={e.key}
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke="var(--action)"
                    strokeOpacity={0.3}
                    strokeDasharray="3 3"
                    strokeWidth={1.75}
                  />
                ))}
              {edges
                .filter((e) => e.activeNow)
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

              {layoutNodes.map(({ node, cx, cy, activeNow, inFinalTree, stepInfo }) => {
                const isInspected = inspectedNode?.id === node.id;
                const isKeystone = node.cost >= 2 || node.id === 0;
                const r = isKeystone ? 16 : 13;
                return (
                  <g
                    key={node.id}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={node.name}
                    aria-pressed={isInspected}
                    onClick={() => inspect(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        inspect(node.id);
                      }
                    }}
                    onMouseEnter={() => {
                      if (matchMedia('(min-width:1200px)').matches) setInspectedId(node.id);
                    }}
                  >
                    <circle cx={cx} cy={cy} r={20} fill="transparent" />
                    {isKeystone ? (
                      <polygon
                        points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
                        fill={
                          activeNow ? 'var(--action)' : inFinalTree ? 'var(--action-tint)' : 'var(--g-elev)'
                        }
                        stroke={
                          isInspected
                            ? 'var(--ink)'
                            : activeNow || inFinalTree
                              ? 'var(--action)'
                              : 'var(--line-strong)'
                        }
                        strokeWidth={isInspected ? 2.2 : 1.4}
                      />
                    ) : (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={r}
                        fill={
                          activeNow ? 'var(--action)' : inFinalTree ? 'var(--action-tint)' : 'var(--g-elev)'
                        }
                        stroke={
                          isInspected
                            ? 'var(--ink)'
                            : activeNow || inFinalTree
                              ? 'var(--action)'
                              : 'var(--line-strong)'
                        }
                        strokeWidth={isInspected ? 2.2 : 1.4}
                      />
                    )}
                    {stepInfo && (
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fill={activeNow ? 'var(--action-ink)' : 'var(--ink)'}
                        fontSize={11}
                        fontWeight={700}
                        fontFamily="inherit"
                        pointerEvents="none"
                      >
                        {stepInfo.unlockLevel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {inspector}
        </div>
      )}
    </section>
  );
}

function NodeInspector({
  node,
  step,
  activeNow,
  byId,
}: {
  node: AbilityNode | null;
  step?: AbilityTreeSolution['unlockOrder'][number];
  activeNow: boolean;
  byId: Map<number, AbilityNode>;
}) {
  return (
    <div className="rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--g-alt)] p-4 space-y-3">
      {node ? (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: activeNow ? 'var(--action)' : 'var(--muted)',
                  }}
                />
                <span>
                  {step ? `Pegar no Nível ${step.unlockLevel} (passo #${step.step})` : 'Fora da árvore ótima'}
                </span>
              </div>
              <h3 className="mt-1 text-[16px] font-semibold text-[var(--ink)]">{node.name}</h3>
            </div>
            <span className="font-mono-num text-[13px] font-semibold text-[var(--ink)] border border-[var(--line-strong)] rounded-[var(--r-sm)] px-2 py-0.5 shrink-0">
              {node.cost} AP
            </span>
          </div>

          {(node.archetype || node.archetypeReq || node.minLevel) && (
            <div className="flex flex-wrap gap-2 text-[13px] text-[var(--ink-secondary)]">
              {node.archetype && <span>Arquétipo: {node.archetype}</span>}
              {node.archetypeReq ? (
                <span className="font-mono-num text-[var(--muted)]">
                  (Req. {node.archetypeReqName || node.archetype}: {node.archetypeReq})
                </span>
              ) : null}
              {node.minLevel ? (
                <span className="font-mono-num text-[var(--muted)]">· Lv. mín. {node.minLevel}</span>
              ) : null}
            </div>
          )}

          <p className="text-[13px] leading-relaxed text-[var(--ink-secondary)] border-t border-[var(--line)] pt-3">
            {node.desc ? cleanNodeDesc(node.desc) : 'Nó de conexão / melhoria de habilidade.'}
          </p>

          {node.parents.length > 0 && (
            <div className="text-[13px] text-[var(--muted)] border-t border-[var(--line)] pt-2">
              Vem de: {node.parents.map((pid) => byId.get(pid)?.name || `#${pid}`).join(' ou ')}
            </div>
          )}

          {node.blockers.length > 0 && (
            <div className="text-[13px] text-[var(--muted)] border-t border-[var(--line)] pt-2">
              Incompatível com: {node.blockers.map((bid) => byId.get(bid)?.name || `#${bid}`).join(', ')}
            </div>
          )}
        </>
      ) : (
        <p className="text-[13px] text-[var(--muted)]">
          Clique em qualquer linha da tabela ou nó do grafo para ver os detalhes.
        </p>
      )}
    </div>
  );
}
