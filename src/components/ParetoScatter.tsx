import { useMemo, useState } from 'react';
import type { EvaluatedBuild } from '../engine/types';

type AxisMetric = 'dps' | 'ehp' | 'sustainScore' | 'xpBonus' | 'walkSpeed';

const AXIS_LABELS: Record<AxisMetric, string> = {
  dps: 'DPS efetivo',
  ehp: 'EHP',
  sustainScore: 'Sustain',
  xpBonus: 'XP bonus (%)',
  walkSpeed: 'Walk speed (%)',
};

interface ParetoScatterProps {
  builds: EvaluatedBuild[];
  selectedId: string | null;
  onSelect: (build: EvaluatedBuild) => void;
}

export function ParetoScatter({ builds, selectedId, onSelect }: ParetoScatterProps) {
  const [xAxis, setXAxis] = useState<AxisMetric>('ehp');
  const [yAxis, setYAxis] = useState<AxisMetric>('dps');
  const [hovered, setHovered] = useState<EvaluatedBuild | null>(null);

  const width = 640;
  const height = 270;
  const padL = 66;
  const padR = 20;
  const padT = 18;
  const padB = 40;

  const { points, xMin, xMax, yMin, yMax, frontierPath } = useMemo(() => {
    if (builds.length === 0) {
      return { points: [], xMin: 0, xMax: 1, yMin: 0, yMax: 1, frontierPath: '' };
    }
    const xs = builds.map((b) => b.metrics[xAxis]);
    const ys = builds.map((b) => b.metrics[yAxis]);
    const rawXMin = Math.min(...xs);
    const rawXMax = Math.max(...xs);
    const rawYMin = Math.min(...ys);
    const rawYMax = Math.max(...ys);

    const xSpan = Math.max(1, rawXMax - rawXMin);
    const ySpan = Math.max(1, rawYMax - rawYMin);
    const x0 = rawXMin - xSpan * 0.08;
    const x1 = rawXMax + xSpan * 0.08;
    const y0 = rawYMin - ySpan * 0.08;
    const y1 = rawYMax + ySpan * 0.08;

    const scaleX = (v: number) => padL + ((v - x0) / (x1 - x0)) * (width - padL - padR);
    const scaleY = (v: number) => height - padB - ((v - y0) / (y1 - y0)) * (height - padT - padB);

    const pts = builds.map((b) => ({
      build: b,
      cx: scaleX(b.metrics[xAxis]),
      cy: scaleY(b.metrics[yAxis]),
      xVal: b.metrics[xAxis],
      yVal: b.metrics[yAxis],
    }));

    const sorted = [...pts].sort((a, b) => a.xVal - b.xVal || b.yVal - a.yVal);
    const env: typeof pts = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
      const p = sorted[i];
      if (env.length === 0 || p.yVal > env[env.length - 1].yVal) {
        env.push(p);
      }
    }
    env.reverse();
    const path = env.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ');

    return { points: pts, xMin: x0, xMax: x1, yMin: y0, yMax: y1, frontierPath: path };
  }, [builds, xAxis, yAxis]);

  const fmtAxis = (v: number) => {
    if (Math.abs(v) >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return Math.round(v).toString();
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">Fronteira de Pareto</h2>
          <p className="text-[13px] text-[var(--muted)]">
            Clique em um ponto para inspecionar a build correspondente.
          </p>
        </div>

        <div className="flex items-center gap-3 text-[13px]">
          <label className="flex items-center gap-1.5 text-[var(--muted)]">
            <span>Eixo X</span>
            <select
              value={xAxis}
              onChange={(e) => setXAxis(e.target.value as AxisMetric)}
              className="field-input !w-auto !h-8"
            >
              {(Object.keys(AXIS_LABELS) as AxisMetric[]).map((k) => (
                <option key={k} value={k}>
                  {AXIS_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-[var(--muted)]">
            <span>Eixo Y</span>
            <select
              value={yAxis}
              onChange={(e) => setYAxis(e.target.value as AxisMetric)}
              className="field-input !w-auto !h-8"
            >
              {(Object.keys(AXIS_LABELS) as AxisMetric[]).map((k) => (
                <option key={k} value={k}>
                  {AXIS_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="relative rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--g-alt)] p-4">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label={`Gráfico de Pareto: ${AXIS_LABELS[yAxis]} vs ${AXIS_LABELS[xAxis]}`}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + t * (height - padT - padB);
            const val = yMax - t * (yMax - yMin);
            return (
              <g key={`gy-${t}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--line)"
                />
                <text
                  x={padL - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--muted)"
                  fontSize={11}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {fmtAxis(val)}
                </text>
              </g>
            );
          })}

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const x = padL + t * (width - padL - padR);
            const val = xMin + t * (xMax - xMin);
            return (
              <g key={`gx-${t}`}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={height - padB}
                  stroke="var(--line)"
                />
                <text
                  x={x}
                  y={height - padB + 16}
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize={11}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {fmtAxis(val)}
                </text>
              </g>
            );
          })}

          <text
            x={(padL + width - padR) / 2}
            y={height - 4}
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize={12}
            fontWeight={500}
          >
            {AXIS_LABELS[xAxis]}
          </text>
          <text
            x={14}
            y={(padT + height - padB) / 2}
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize={12}
            fontWeight={500}
            transform={`rotate(-90 14 ${(padT + height - padB) / 2})`}
          >
            {AXIS_LABELS[yAxis]}
          </text>

          {frontierPath && (
            <path
              d={frontierPath}
              fill="none"
              stroke="var(--action)"
              strokeWidth={1.5}
              strokeOpacity={0.65}
              strokeDasharray="4 3"
            />
          )}

          {points.map((p) => {
            const isSelected = p.build.id === selectedId;
            const isHovered = hovered?.id === p.build.id;
            return (
              <circle
                key={p.build.id}
                cx={p.cx}
                cy={p.cy}
                r={isSelected ? 7 : isHovered ? 6 : 4.5}
                fill={isSelected ? 'var(--action)' : 'var(--ink)'}
                fillOpacity={isSelected ? 1 : p.build.constraintsMet ? 0.75 : 0.35}
                stroke={isSelected ? 'var(--ink)' : 'var(--g-alt)'}
                strokeWidth={isSelected ? 2 : 1.5}
                className="cursor-pointer transition-all"
                onClick={() => onSelect(p.build)}
                onMouseEnter={() => setHovered(p.build)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
        </svg>

        {hovered && (
          <div className="pointer-events-none absolute right-4 top-4 rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--g-main)] px-3 py-2 text-[13px]">
            <div className="font-semibold text-[var(--ink)]">{hovered.slots.weapon.name}</div>
            <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono-num text-[13px] text-[var(--muted)]">
              <span>DPS {Math.round(hovered.metrics.dps).toLocaleString('pt-BR')}</span>
              <span>EHP {Math.round(hovered.metrics.ehp).toLocaleString('pt-BR')}</span>
              <span>Mana {hovered.metrics.netManaPerSec.toFixed(1)}/s</span>
              <span>XP {hovered.metrics.xpBonus}% · WS {hovered.metrics.walkSpeed}%</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
