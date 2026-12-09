import type { EvaluatedBuild } from '../engine/types';

interface ParetoTableProps {
  builds: EvaluatedBuild[];
  selectedId: string | null;
  onSelect: (build: EvaluatedBuild) => void;
}

export function ParetoTable({ builds, selectedId, onSelect }: ParetoTableProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[16px] font-semibold text-[var(--ink)]">
          Soluções não-dominadas ({builds.length})
        </h2>
        <span className="text-[13px] text-[var(--muted)]">
          Ordenadas pelo score ponderado
        </span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="pareto-table-caption"
        className="table-wrapper"
      >
        <table className="pareto-table">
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
            {builds.map((b, idx) => {
              const active = b.id === selectedId;
              return (
                <tr
                  key={b.id}
                  data-active={active}
                  onClick={() => onSelect(b)}
                >
                  <td data-label="#" className="font-mono-num text-[var(--muted)]">
                    {idx + 1}
                  </td>
                  <td data-label="Arma" className="font-medium text-[var(--ink)]">
                    <span className="inline-flex items-center gap-2">
                      <span className={`inline-block h-2 w-2 rounded-full tier-dot-${b.slots.weapon.tier}`} />
                      <span>{b.slots.weapon.name}</span>
                      <span className="font-mono-num text-[var(--muted)]">
                        Lv. {b.slots.weapon.level}
                      </span>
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
