import { useState } from 'react';
import type { EvaluatedBuild } from '../engine/types';

interface ParetoTableProps {
  builds: EvaluatedBuild[];
  selectedId: string | null;
  onSelect: (build: EvaluatedBuild) => void;
}

export function ParetoTable({ builds, selectedId, onSelect }: ParetoTableProps) {
  const [order, setOrder] = useState<'score' | 'dps' | 'ehp' | 'netManaPerSec' | 'xpBonus' | 'walkSpeed'>(
    'score',
  );
  const sorted = order === 'score' ? builds : [...builds].sort((a, b) => b.metrics[order] - a.metrics[order]);
  return (
    <section className="space-y-3">
      <div className="flex items-baseline flex-wrap gap-2 justify-between">
        <h2 className="text-[16px] font-semibold text-[var(--ink)]">Alternativas ({builds.length})</h2>
        <label className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
          Ordenar por
          <select
            aria-label="Ordenar por"
            className="field-input !w-auto"
            value={order}
            onChange={(e) => setOrder(e.target.value as typeof order)}
          >
            <option value="score">Score</option>
            <option value="dps">DPS</option>
            <option value="ehp">EHP</option>
            <option value="netManaPerSec">Mana/s</option>
            <option value="xpBonus">XP</option>
            <option value="walkSpeed">Velocidade</option>
          </select>
        </label>
      </div>

      <div tabIndex={0} role="region" aria-labelledby="pareto-table-caption" className="table-wrapper">
        <table className="pareto-table alternatives">
          <caption id="pareto-table-caption" className="sr-only">
            Tabela de builds ótimas da fronteira de Pareto
          </caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Arma</th>
              <th scope="col">DPS</th>
              <th scope="col">EHP</th>
              <th scope="col">Mana/s</th>
              <th scope="col">XP %</th>
              <th scope="col">WS %</th>
              <th scope="col">SP</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((b) => {
              const active = b.id === selectedId;
              return (
                <tr key={b.id} data-active={active} onClick={() => onSelect(b)}>
                  <td data-label="#" className="font-mono-num text-[var(--muted)]">
                    {builds.indexOf(b) + 1}
                  </td>
                  <td data-label="Arma" className="font-medium text-[var(--ink)]">
                    <span className="inline-flex items-center gap-2">
                      <span className={`inline-block h-2 w-2 rounded-full tier-dot-${b.slots.weapon.tier}`} />
                      <button
                        aria-pressed={active}
                        aria-label={`Selecionar build ${builds.indexOf(b) + 1}, ${b.slots.weapon.name}`}
                      >
                        {b.slots.weapon.name}
                      </button>
                      <span className="font-mono-num text-[var(--muted)]">Lv. {b.slots.weapon.level}</span>
                    </span>
                  </td>
                  <td data-label="DPS" className="font-mono-num font-semibold text-[var(--ink)]">
                    {Math.round(b.metrics.dps).toLocaleString('pt-BR')}
                  </td>
                  <td data-label="EHP" className="font-mono-num text-[var(--ink-secondary)]">
                    {Math.round(b.metrics.ehp).toLocaleString('pt-BR')}
                  </td>
                  <td data-label="Mana/s" className="font-mono-num text-[var(--ink-secondary)]">
                    {b.metrics.netManaPerSec >= 0 ? '+' : ''}
                    {b.metrics.netManaPerSec.toFixed(1)}
                  </td>
                  <td data-label="XP %" className="font-mono-num text-[var(--ink-secondary)]">
                    {b.metrics.xpBonus >= 0 ? '+' : ''}
                    {b.metrics.xpBonus}%
                  </td>
                  <td data-label="WS %" className="font-mono-num text-[var(--ink-secondary)]">
                    {b.metrics.walkSpeed >= 0 ? '+' : ''}
                    {b.metrics.walkSpeed}%
                  </td>
                  <td data-label="SP" className="font-mono-num text-[var(--muted)]">
                    {b.sp.totalAssigned}/{b.sp.budget}
                  </td>
                  <td data-label="Status" className="text-[13px]">
                    <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: b.constraintsMet ? 'var(--ok)' : 'var(--warn)' }}
                      />
                      {b.constraintsMet ? 'Válida' : 'Parcial'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
