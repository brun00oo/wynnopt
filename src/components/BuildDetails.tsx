import { Sprite } from './Sprite';
import { Modal } from './Modal';
import { useState } from 'react';
import {
  Check,
  Swords,
  Shield,
  Droplet,
  Footprints,
  Copy,
  Download,
  ExternalLink,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  ATTACK_SPEED_LABELS,
  EQUIP_SLOTS,
  SLOT_LABELS,
  SKILL_FULL_NAMES,
  SKILL_NAMES,
} from '../engine/constants';
import { formatBuildMarkdown, formatPowdersShort } from '../engine/export';
import { resolveIdValue } from '../engine/skillPoints';
import type { EquipSlot, EvaluatedBuild, OptimizationConfig, WynnItem } from '../engine/types';

interface BuildDetailsProps {
  build: EvaluatedBuild;
  config: OptimizationConfig;
  draft: OptimizationConfig;
  onToggleLock: (slot: EquipSlot, itemId: string) => void;
}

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

export function ExportBuild({ build, config }: Pick<BuildDetailsProps, 'build' | 'config'>) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyMarkdown = async () => {
    const md = formatBuildMarkdown(build, config);
    try {
      await navigator.clipboard.writeText(md);
      setFailed(false);
    } catch {
      setFailed(true);
      return;
    }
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
          {
            id: build.slots[s].id,
            name: build.slots[s].name,
            level: build.slots[s].level,
            tier: build.slots[s].tier,
          },
        ]),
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
    <div className="export">
      <button className="btn-secondary" onClick={() => setOpen(true)} aria-label="Exportar build">
        <Download size={16} />
        <span>Exportar</span>
      </button>
      {open && (
        <Modal label="Exportar build" onClose={() => setOpen(false)}>
          <h2>Exportar build</h2>
          <p className="capitalize">
            {config.wynnClass} · Nível {config.level} · {build.slots.weapon.name}
          </p>
          <div className="export-actions">
            <button className="btn-secondary" onClick={handleCopyMarkdown}>
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copiado' : 'Copiar Markdown'}
            </button>
            <button className="btn-secondary" onClick={handleDownloadJson}>
              <Download size={16} />
              Baixar JSON
            </button>
            <a
              href="https://hppeng-wynn.github.io/builder/"
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
            >
              <ExternalLink size={16} />
              Abrir WynnBuilder
            </a>
          </div>
          {failed && (
            <textarea
              readOnly
              aria-label="Copiar Markdown manualmente"
              onFocus={(e) => e.target.select()}
              value={formatBuildMarkdown(build, config)}
            />
          )}
        </Modal>
      )}
    </div>
  );
}

const number = (val: number) => Math.round(val).toLocaleString('pt-BR');
const signed = (val: number) => (val >= 0 ? '+' : '') + val.toLocaleString('pt-BR');
const baseLabels: Record<string, string> = {
  hp: 'Vida',
  nDmg: 'Dano neutro',
  eDmg: 'Dano de terra',
  tDmg: 'Dano de raio',
  wDmg: 'Dano de água',
  fDmg: 'Dano de fogo',
  aDmg: 'Dano de ar',
  eDef: 'Defesa de terra',
  tDef: 'Defesa de raio',
  wDef: 'Defesa de água',
  fDef: 'Defesa de fogo',
  aDef: 'Defesa de ar',
};

export function BuildDetails({ build, config, draft, onToggleLock }: BuildDetailsProps) {
  const [inspect, setInspect] = useState<EquipSlot | null>(null);
  const m = build.metrics;
  const c = config.constraints;
  const missed = [
    !build.sp.feasible && `faltam ${build.sp.deficit} SP`,
    m.ehp < c.minEhp && `EHP abaixo de ${number(c.minEhp)}`,
    m.netManaPerSec < c.minManaRegen && `mana abaixo de ${c.minManaRegen}/s`,
    m.walkSpeed < c.minWalkSpeed && `velocidade abaixo de ${c.minWalkSpeed}%`,
    m.xpBonus < c.minXpBonus && `XP abaixo de ${c.minXpBonus}%`,
  ].filter(Boolean);
  const powderText = (slot: EquipSlot) => {
    const powders =
      slot === 'weapon'
        ? build.powders.weapon
        : slot === 'helmet' || slot === 'chestplate' || slot === 'leggings' || slot === 'boots'
          ? build.powders.armour[slot]
          : undefined;
    if (!powders?.length) return '—';
    const codes = powders.map((powder) => formatPowdersShort([powder]));
    return new Set(codes).size === 1 && codes.length > 1 ? `${codes.length}× ${codes[0]}` : codes.join(' ');
  };
  const item = inspect && build.slots[inspect];

  return (
    <div className="build">
      {!build.constraintsMet && (
        <p className="notice" role="status">
          Build parcial · {missed.join(', ') || 'vida abaixo do mínimo'}
        </p>
      )}
      <div className="stats">
        <div>
          <h3>
            <Swords />
            DPS efetivo
          </h3>
          <strong>{number(m.dps)}</strong>
          <p>
            Spell {number(m.spellDps)} · Melee {number(m.meleeDps)}
          </p>
        </div>
        <div>
          <h3>
            <Shield />
            Vida efetiva
          </h3>
          <strong>
            {number(m.ehp)} <small>EHP</small>
          </strong>
          <p>
            HP {number(m.hp)} · Def {number(m.defReductionPct)}% · Agi {number(m.agiDodgePct)}%
          </p>
        </div>
        <div>
          <h3>
            <Droplet />
            Mana líquida
          </h3>
          <strong>
            {signed(Number(m.netManaPerSec.toFixed(1)))} <small>/s</small>
          </strong>
          <p>
            MR {m.manaRegen} · MS {m.manaSteal} · Custo {m.spellCost}
          </p>
        </div>
        <div>
          <h3>
            <Footprints />
            Velocidade
          </h3>
          <strong>{signed(m.walkSpeed)}%</strong>
          <p>
            XP {signed(m.xpBonus)}% · Loot {signed(m.lootBonus)}%
          </p>
        </div>
      </div>

      <section>
        <div className="section-heading">
          <h2>Equipamentos</h2>
          <span>
            <Lock size={13} />
            {Object.keys(draft.lockedItems).length} / 9 travados
          </span>
        </div>
        {build.activeSets.length > 0 && (
          <p className="sets">
            {build.activeSets.map((s) => `Set ${s.name} (${s.count} peças)`).join(' · ')}
          </p>
        )}
        <div className="equipment">
          {EQUIP_SLOTS.map((slot) => {
            const gear = build.slots[slot];
            const locked = draft.lockedItems[slot] === gear.id;
            const powders = powderText(slot);
            const ids = summarizeTopIds(gear, config.rollMode);
            return (
              <div key={slot} className={`gear-tile ${gear.tier}`} data-locked={locked}>
                <button
                  className="piece"
                  onClick={() => setInspect(slot)}
                  aria-label={`Inspecionar ${gear.name}, ${gear.tier}`}
                >
                  <span className="gear-head">
                    <span className="slot">
                      <Sprite name={slot === 'weapon' ? config.wynnClass : slot} />
                    </span>
                    <span>
                      <small>
                        {SLOT_LABELS[slot]} · Nv. {gear.level}
                      </small>
                      <strong>{gear.name}</strong>
                    </span>
                  </span>
                  <span className="bonuses">
                    {ids.map((id) => (
                      <span key={id}>{id}</span>
                    ))}
                    {powders !== '—' && (
                      <span className="powders" title="Powders por elemento e tier">
                        {powders}
                      </span>
                    )}
                    {!ids.length && powders === '—' && (
                      <span>
                        {gear.reqs
                          ?.map((v, i) => (v > 0 ? SKILL_NAMES[i] + ' ' + v : ''))
                          .filter(Boolean)
                          .join(' · ') || 'Ver atributos'}
                      </span>
                    )}
                  </span>
                </button>
                <button
                  className="lock"
                  aria-pressed={locked}
                  onClick={() => onToggleLock(slot, gear.id)}
                  aria-label={`${locked ? 'Destravar' : 'Travar'} ${SLOT_LABELS[slot]}`}
                  title={locked ? 'Destravar item' : 'Manter na próxima busca'}
                >
                  {locked ? <Lock size={16} /> : <Unlock size={16} />}
                </button>
              </div>
            );
          })}
        </div>
      </section>
      {item && inspect && (
        <Modal label={item.name} onClose={() => setInspect(null)}>
          <div className={item.tier}>
            <div className="gear-head">
              <span className="slot">
                <Sprite name={inspect === 'weapon' ? config.wynnClass : inspect} />
              </span>
              <span>
                <small>
                  {SLOT_LABELS[inspect]} · Nv. {item.level} · {item.tier}
                </small>
                <strong>{item.name}</strong>
              </span>
            </div>
            <dl>
              {item.reqs?.map(
                (value, i) =>
                  value > 0 && (
                    <div key={i}>
                      <dt>{SKILL_FULL_NAMES[i]} mín.</dt>
                      <dd>{value}</dd>
                    </div>
                  ),
              )}
              {item.attackSpeed && (
                <div>
                  <dt>Velocidade de ataque efetiva</dt>
                  <dd>{ATTACK_SPEED_LABELS[m.effectiveAttackSpeed]}</dd>
                </div>
              )}
              {item.powderSlots > 0 && (
                <div>
                  <dt>Powders · {item.powderSlots} slots</dt>
                  <dd>{powderText(inspect)}</dd>
                </div>
              )}
              {Object.entries(item.base ?? {}).map(([key, v]) => (
                <div key={key}>
                  <dt>{baseLabels[key] ?? key}</dt>
                  <dd>{Array.isArray(v) ? v.join(' – ') : v}</dd>
                </div>
              ))}
              {Object.entries(item.ids).map(([key, v]) => (
                <div key={key}>
                  <dt>{key.replace(/([A-Z])/g, ' $1')}</dt>
                  <dd>{signed(resolveIdValue(v, config.rollMode))}</dd>
                </div>
              ))}
            </dl>
            <button className="btn-secondary w-full" onClick={() => onToggleLock(inspect, item.id)}>
              {draft.lockedItems[inspect] === item.id ? 'Destravar item' : 'Travar para a próxima busca'}
            </button>
          </div>
        </Modal>
      )}

      {/* Skill Points Ledger */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--ink)]">Pontos de habilidade</h2>
          <span className="font-mono-num text-[13px] text-[var(--muted)]">
            Atribuídos <strong className="font-medium text-[var(--ink)]">{build.sp.totalAssigned}</strong> /{' '}
            {build.sp.budget}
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
                  <span className="font-mono-num text-[18px] font-semibold text-[var(--ink)]">{total}</span>
                </div>
                <div className="mt-2 h-[3px] w-full bg-[var(--line)]">
                  <div className="h-full bg-[var(--action)]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-2 flex justify-between font-mono-num text-[13px] text-[var(--muted)]">
                  <span title="Atribuídos">{assigned} SP</span>
                  <span title="Bônus dos itens">{bonus >= 0 ? `+${bonus}` : bonus}</span>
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
