import { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  ATTACK_SPEED_LABELS,
  EQUIP_SLOTS,
  SKILL_FULL_NAMES,
  SKILL_NAMES,
} from '../engine/constants';
import { formatBuildMarkdown, formatPowdersShort } from '../engine/export';
import { resolveIdValue } from '../engine/skillPoints';
import type { EquipSlot, EvaluatedBuild, OptimizationConfig, WynnItem } from '../engine/types';

interface BuildDetailsProps {
  build: EvaluatedBuild;
  config: OptimizationConfig;
  onToggleLock: (slot: EquipSlot, itemId: string) => void;
}

const SLOT_LABELS: Record<EquipSlot, string> = {
  helmet: 'Helmet',
  chestplate: 'Chestplate',
  leggings: 'Leggings',
  boots: 'Boots',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  bracelet: 'Bracelet',
  necklace: 'Necklace',
  weapon: 'Weapon',
};

function summarizeTopIds(item: WynnItem, rollMode: 'max' | 'average'): string[] {
  const highlights: Array<[string, string]> = [
    ['spellDamage', '% Spell'],
    ['rawSpellDamage', ' Raw Spell'],
    ['mainAttackDamage', '% Melee'],
    ['rawMainAttackDamage', ' Raw Melee'],
    ['manaRegen', '/5s MR'],
    ['manaSteal', '/3s MS'],
    ['lifeSteal', '/3s LS'],
    ['rawHealth', ' HP'],
    ['combatExperience', '% XP'],
    ['walkSpeed', '% WS'],
    ['rawAttackSpeed', ' Atk'],
  ];
  const out: string[] = [];
  for (const [key, suffix] of highlights) {
    const val = resolveIdValue(item.ids[key], rollMode);
    if (val !== 0) {
      out.push(`${val > 0 ? '+' : ''}${val}${suffix}`);
    }
    if (out.length >= 3) break;
  }
  return out;
}

export function BuildDetails({ build, config, onToggleLock }: BuildDetailsProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyMarkdown = async () => {
    const md = formatBuildMarkdown(build, config);
    await navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadJson = () => {
    const payload = {
      config,
      metrics: build.metrics,
      skillPoints: build.sp,
      activeSets: build.activeSets,
      powders: build.powders,
      items: Object.fromEntries(
        EQUIP_SLOTS.map((s) => [
          s,
          { id: build.slots[s].id, name: build.slots[s].name, level: build.slots[s].level, tier: build.slots[s].tier },
        ])
      ),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wynnopt-${config.wynnClass}-lv${config.level}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Status & Actions Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink)]">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: build.constraintsMet ? 'var(--ok)' : 'var(--warn)' }}
            />
            {build.constraintsMet
              ? 'Build válida'
              : !build.sp.feasible
                ? `Restrição parcial (déficit de ${build.sp.deficit} SP)`
                : 'Restrição parcial (mínimos de EHP/Mana/XP/WS)'}
          </span>
          <span className="text-[var(--line-strong)]">|</span>
          <span className="font-mono-num text-[13px] text-[var(--muted)]">
            Score <strong className="font-medium text-[var(--ink)]">{build.score.toFixed(3)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleCopyMarkdown} className="btn-secondary">
            {copied ? <Check className="h-3.5 w-3.5 text-[var(--ok)]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar Markdown'}</span>
          </button>
          <button type="button" onClick={handleDownloadJson} className="btn-secondary">
            <Download className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
          <a
            href="https://hppeng-wynn.github.io/builder/"
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Wynnbuilder</span>
          </a>
        </div>
      </div>

      {/* Unified 4-Column Metric Ledger */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[var(--line)] rounded-[var(--r-lg)] bg-[var(--g-alt)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
        <div className="p-4">
          <div className="text-[13px] font-medium text-[var(--muted)]">DPS efetivo</div>
          <div className="mt-1 font-mono-num text-[28px] font-semibold leading-tight text-[var(--ink)]">
            {Math.round(build.metrics.dps).toLocaleString('pt-BR')}
          </div>
          <div className="mt-2 flex justify-between font-mono-num text-[13px] text-[var(--muted)]">
            <span>Spell {Math.round(build.metrics.spellDps).toLocaleString('pt-BR')}</span>
            <span>Melee {Math.round(build.metrics.meleeDps).toLocaleString('pt-BR')}</span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[13px] font-medium text-[var(--muted)]">EHP</div>
          <div className="mt-1 font-mono-num text-[28px] font-semibold leading-tight text-[var(--ink)]">
            {Math.round(build.metrics.ehp).toLocaleString('pt-BR')}
          </div>
          <div className="mt-2 flex justify-between font-mono-num text-[13px] text-[var(--muted)]">
            <span>HP {Math.round(build.metrics.hp).toLocaleString('pt-BR')}</span>
            <span>
              Def {build.metrics.defReductionPct.toFixed(0)}% · Agi {build.metrics.agiDodgePct.toFixed(0)}%
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[13px] font-medium text-[var(--muted)]">Mana líquida</div>
          <div className="mt-1 font-mono-num text-[28px] font-semibold leading-tight text-[var(--ink)]">
            {build.metrics.netManaPerSec >= 0 ? '+' : ''}
            {build.metrics.netManaPerSec.toFixed(1)}/s
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 font-mono-num text-[13px] text-[var(--muted)]">
            <span className="whitespace-nowrap">MR {build.metrics.manaRegen} · MS {build.metrics.manaSteal}</span>
            <span className="whitespace-nowrap">Custo {build.metrics.spellCost}</span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[13px] font-medium text-[var(--muted)]">Utilidade</div>
          <div className="mt-1 flex items-baseline gap-3 font-mono-num text-[22px] font-semibold leading-tight text-[var(--ink)]">
            <span>
              {build.metrics.xpBonus >= 0 ? '+' : ''}
              {build.metrics.xpBonus}% XP
            </span>
            <span className="text-[var(--muted)]">/</span>
            <span>
              {build.metrics.walkSpeed >= 0 ? '+' : ''}
              {build.metrics.walkSpeed}% WS
            </span>
          </div>
          <div className="mt-2 flex justify-between font-mono-num text-[13px] text-[var(--muted)]">
            <span>{ATTACK_SPEED_LABELS[build.metrics.effectiveAttackSpeed]}</span>
            <span>Loot {build.metrics.lootBonus >= 0 ? '+' : ''}{build.metrics.lootBonus}%</span>
          </div>
        </div>
      </div>

      {/* Unified 3x3 Equipment Ledger */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">Equipamentos e powders</h2>
          {build.activeSets.length > 0 && (
            <div className="flex flex-wrap gap-3 text-[13px] text-[var(--ink-secondary)]">
              {build.activeSets.map((s) => (
                <span key={s.name} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
                  Set {s.name} ({s.count} peças)
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-[var(--line)] border border-[var(--line)] rounded-[var(--r-lg)] overflow-hidden">
          {EQUIP_SLOTS.map((slot) => {
            const item = build.slots[slot];
            const isLocked = config.lockedItems[slot] === item.id;
            const powderStr =
              slot === 'weapon'
                ? formatPowdersShort(build.powders.weapon)
                : slot === 'helmet' || slot === 'chestplate' || slot === 'leggings' || slot === 'boots'
                  ? formatPowdersShort(build.powders.armour[slot])
                  : '—';
            const topIds = summarizeTopIds(item, config.rollMode);

            return (
              <div key={slot} className="gear-tile flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                        <span className={`inline-block h-2 w-2 rounded-full tier-dot-${item.tier}`} />
                        <span>{SLOT_LABELS[slot]}</span>
                        <span className="font-mono-num">Lv. {item.level}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[15px] font-semibold text-[var(--ink)]">
                        {item.name}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleLock(slot, item.id)}
                      title={isLocked ? 'Destravar este item' : 'Travar este item para a próxima busca'}
                      className={`shrink-0 h-8 w-8 inline-flex items-center justify-center rounded-[var(--r-sm)] border cursor-pointer transition ${
                        isLocked
                          ? 'border-[var(--action)] bg-[var(--action-tint)] text-[var(--action)]'
                          : 'border-[var(--line)] bg-transparent text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  {topIds.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 font-mono-num text-[13px] text-[var(--ink-secondary)]">
                      {topIds.map((txt) => (
                        <span key={txt}>{txt}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2.5 font-mono-num text-[13px] text-[var(--muted)]">
                  <span>
                    Powders <strong className="font-medium text-[var(--ink)]">{powderStr}</strong>
                  </span>
                  {item.reqs && (
                    <span>
                      {item.reqs
                        .map((r, i) => (r > 0 ? `${SKILL_NAMES[i][0]}${r}` : null))
                        .filter(Boolean)
                        .join(' ')}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Skill Points Ledger */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">Skill points</h2>
          <span className="font-mono-num text-[13px] text-[var(--muted)]">
            Atribuídos <strong className="font-medium text-[var(--ink)]">{build.sp.totalAssigned}</strong> / {build.sp.budget}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 border border-[var(--line)] rounded-[var(--r-lg)] bg-[var(--g-alt)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
          {SKILL_NAMES.map((abbr, i) => {
            const assigned = build.sp.assigned[i];
            const bonus = build.sp.bonus[i];
            const total = build.sp.total[i];
            const pct = Math.min(100, Math.max(0, (total / 150) * 100));
            return (
              <div key={abbr} className="p-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-medium text-[var(--muted)]" title={SKILL_FULL_NAMES[i]}>
                    {abbr}
                  </span>
                  <span className="font-mono-num text-[18px] font-semibold text-[var(--ink)]">
                    {total}
                  </span>
                </div>
                <div className="mt-2 h-[3px] w-full bg-[var(--line)]">
                  <div
                    className="h-full bg-[var(--action)]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="mt-2 flex justify-between font-mono-num text-[13px] text-[var(--muted)]">
                  <span>+{assigned}</span>
                  <span>{bonus >= 0 ? `+${bonus}` : bonus}</span>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[13px] text-[var(--muted)] leading-relaxed">
          <span className="font-medium text-[var(--ink-secondary)]">Ordem de equipar: </span>
          {build.sp.equipOrder.map((s, idx) => (
            <span key={s}>
              {idx > 0 && ' → '}
              <span className="text-[var(--ink)]">{build.slots[s].name}</span>
            </span>
          ))}
        </p>
      </section>
    </div>
  );
}
