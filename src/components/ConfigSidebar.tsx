import { useMemo, useState } from 'react';
import { Sprite } from './Sprite';
import {
  Zap,
  SlidersHorizontal,
  Crosshair,
  Shield,
  Lock,
  RotateCcw,
  Unlock,
  ChevronDown,
  ListFilter,
  Network,
} from 'lucide-react';
import { getAbilityPointBudget } from '../engine/abilityTree';
import {
  ARCHETYPE_PRESETS,
  CLASS_INFO,
  EQUIP_SLOTS,
  SLOT_LABELS,
  getSkillPointBudget,
} from '../engine/constants';
import type {
  BuildWeights,
  EquipSlot,
  OptimizationConfig,
  Playstyle,
  WynnClass,
  WynnDatabase,
} from '../engine/types';

interface ConfigSidebarProps {
  db: WynnDatabase | null;
  config: OptimizationConfig;
  onChange: (next: OptimizationConfig) => void;
  onRun: () => void;
  isRunning: boolean;
  onReset: () => void;
  pending: boolean;
}

const WEIGHT_PRESETS: Array<{ label: string; weights: BuildWeights }> = [
  {
    label: 'Balanceada',
    weights: { dps: 85, ehp: 55, sustain: 45, xpBonus: 0, walkSpeed: 15 },
  },
  {
    label: 'Glass cannon',
    weights: { dps: 100, ehp: 10, sustain: 35, xpBonus: 0, walkSpeed: 10 },
  },
  {
    label: 'Tank / EHP',
    weights: { dps: 35, ehp: 100, sustain: 60, xpBonus: 0, walkSpeed: 10 },
  },
  {
    label: 'Up / Leveling',
    weights: { dps: 60, ehp: 35, sustain: 35, xpBonus: 95, walkSpeed: 50 },
  },
];

export function getSuggestedMinEhp(level: number): number {
  if (level <= 15) return 0;
  const raw = 20000 * Math.pow(level / 105, 2);
  return Math.max(500, Math.round(raw / 500) * 500);
}

export function ConfigSidebar({
  db,
  config,
  onChange,
  onRun,
  isRunning,
  onReset,
  pending,
}: ConfigSidebarProps) {
  const [editingLevel, setEditingLevel] = useState<string | null>(null);
  const [lockSlot, setLockSlot] = useState<EquipSlot>('weapon');
  const [lockSearch, setLockSearch] = useState('');

  const archetypes = useMemo(
    () => ARCHETYPE_PRESETS.filter((a) => a.wynnClass === config.wynnClass),
    [config.wynnClass],
  );

  const spBudget = getSkillPointBudget(config.level);
  const apBudget = getAbilityPointBudget(config.level);
  const maxLevel = db?.meta.maxLevel ?? 120;

  const classTreeArchetypes = useMemo(() => {
    const nodes = db?.atrees?.[config.wynnClass] || [];
    return Array.from(new Set(nodes.map((n) => n.archetype).filter((a): a is string => Boolean(a))));
  }, [db, config.wynnClass]);

  const extractArchetypeName = (presetName: string) => presetName.split(' (')[0].trim();

  const updateClass = (wynnClass: WynnClass) => {
    if (wynnClass === config.wynnClass) return;
    const firstArch = ARCHETYPE_PRESETS.find((a) => a.wynnClass === wynnClass)!;
    const nextLocked = { ...config.lockedItems };
    delete nextLocked.weapon;
    onChange({
      ...config,
      wynnClass,
      archetypeId: firstArch.id,
      playstyle: firstArch.playstyle,
      abilityTreeFocusArchetype: extractArchetypeName(firstArch.name),
      lockedItems: nextLocked,
    });
  };

  const updateLevel = (nextLevel: number) => {
    const clamped = Math.max(1, Math.min(maxLevel, Math.round(nextLevel)));
    const wasAutoEhp = config.constraints.minEhp === getSuggestedMinEhp(config.level);
    onChange({
      ...config,
      level: clamped,
      constraints: wasAutoEhp
        ? { ...config.constraints, minEhp: getSuggestedMinEhp(clamped) }
        : config.constraints,
    });
  };

  const lockableItems = useMemo(() => {
    if (!db) return [];
    const rawSlot = lockSlot === 'ring1' || lockSlot === 'ring2' ? 'ring' : lockSlot;
    const weaponSub = CLASS_INFO[config.wynnClass].weaponSubType;
    const q = lockSearch.trim().toLowerCase();
    return db.items
      .filter((it) => {
        if (it.slot !== rawSlot) return false;
        if (it.level > config.level) return false;
        if (it.type === 'weapon' && it.subType !== weaponSub) return false;
        if (it.classReq && it.classReq !== config.wynnClass) return false;
        if (q && !it.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
      .slice(0, 60);
  }, [db, lockSlot, lockSearch, config.level, config.wynnClass]);

  const lockedCount = Object.values(config.lockedItems).filter(Boolean).length;

  const invalidLocks = lockedCount
    ? db?.items.filter(
        (it) =>
          Object.values(config.lockedItems).includes(it.id) &&
          (it.level > config.level ||
            (it.classReq && it.classReq !== config.wynnClass) ||
            (it.type === 'weapon' && it.subType !== CLASS_INFO[config.wynnClass].weaponSubType)),
      )
    : [];
  const lockedItem =
    config.lockedItems[lockSlot] && db?.items.find((it) => it.id === config.lockedItems[lockSlot]);

  return (
    <aside aria-label="Parâmetros da otimização">
      <div className="config-head">
        <SlidersHorizontal size={18} />
        <h2>Configuração</h2>
        <button
          title="Restaurar padrões"
          aria-label="Restaurar padrões"
          onClick={() => {
            onReset();
            setLockSearch('');
          }}
        >
          <RotateCcw size={16} />
        </button>
      </div>
      <div className="config-scroll">
        {/* Class & Level */}
        <section className="p-4 space-y-4 border-b border-[var(--line)]">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--ink)]">Classe</h2>
            <span className="font-mono-num text-[13px] text-[var(--muted)]">
              {spBudget} SP · {apBudget} AP
            </span>
          </div>

          <div className="classes">
            {(Object.keys(CLASS_INFO) as WynnClass[]).map((cls) => {
              const info = CLASS_INFO[cls];
              const active = config.wynnClass === cls;
              return (
                <button key={cls} type="button" onClick={() => updateClass(cls)} aria-pressed={active}>
                  <Sprite name={cls} />
                  {info.name}
                </button>
              );
            })}
          </div>

          <div className="level">
            <div className="flex items-center justify-between">
              <label htmlFor="level-range" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                Nível de combate
              </label>
              <input
                type="number"
                aria-label="Nível de combate"
                min={1}
                max={maxLevel}
                value={editingLevel ?? config.level}
                inputMode="numeric"
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setEditingLevel(e.target.value);
                  if (e.target.value) updateLevel(Number(e.target.value));
                }}
                onBlur={() => setEditingLevel(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="field-input !w-16 !h-8 text-right font-mono-num font-semibold"
              />
            </div>
            <input
              id="level-range"
              style={{ backgroundSize: `${((config.level - 1) * 100) / (maxLevel - 1)}% 100%` }}
              type="range"
              min={1}
              max={maxLevel}
              value={config.level}
              onChange={(e) => updateLevel(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="archetype-select"
              className="block text-[13px] font-medium text-[var(--ink-secondary)]"
            >
              Arquétipo
            </label>
            <select
              id="archetype-select"
              value={config.archetypeId}
              onChange={(e) => {
                const arch = archetypes.find((a) => a.id === e.target.value);
                onChange({
                  ...config,
                  archetypeId: e.target.value,
                  playstyle: arch ? arch.playstyle : config.playstyle,
                  abilityTreeFocusArchetype: arch
                    ? extractArchetypeName(arch.name)
                    : config.abilityTreeFocusArchetype,
                });
              }}
              className="field-input"
            >
              {archetypes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <p>Estilo de combate</p>
            <div className="grid grid-cols-3 gap-1">
              {(['spell', 'melee', 'hybrid'] as Playstyle[]).map((ps) => {
                const label = ps === 'spell' ? 'Spell' : ps === 'melee' ? 'Melee' : 'Hybrid';
                const active = config.playstyle === ps;
                return (
                  <button
                    key={ps}
                    type="button"
                    onClick={() => onChange({ ...config, playstyle: ps })}
                    aria-pressed={active}
                    className="segment"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1.5">
            <p>Rolls dos itens</p>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  ['max', 'Máximos (100%)'],
                  ['average', 'Médios (~70%)'],
                ] as const
              ).map(([mode, label]) => {
                const active = config.rollMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChange({ ...config, rollMode: mode })}
                    aria-pressed={active}
                    className="segment"
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Multi-objective Weights */}
        <details open>
          <summary>
            <Crosshair size={16} />
            Prioridades
            <ChevronDown size={16} />
          </summary>
          <div className="options">
            <div className="grid grid-cols-2 gap-1.5">
              {WEIGHT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onChange({ ...config, weights: { ...p.weights } })}
                  aria-pressed={Object.entries(p.weights).every(
                    ([key, val]) => config.weights[key as keyof BuildWeights] === val,
                  )}
                  className="segment"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5 pt-1">
              {(
                [
                  ['dps', 'DPS'],
                  ['ehp', 'EHP'],
                  ['sustain', 'Sustain'],
                  ['xpBonus', 'XP bonus'],
                  ['walkSpeed', 'Walk speed'],
                ] as Array<[keyof BuildWeights, string]>
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-[13px]">
                    <label htmlFor={`weight-${key}`} className="text-[var(--ink-secondary)]">
                      {label}
                    </label>
                    <span className="font-mono-num text-[var(--muted)]">{config.weights[key]}</span>
                  </div>
                  <input
                    style={{ backgroundSize: `${config.weights[key]}% 100%` }}
                    id={`weight-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    value={config.weights[key]}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        weights: { ...config.weights, [key]: Number(e.target.value) },
                      })
                    }
                    className="w-full cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </div>
        </details>

        <details>
          <summary>
            <Network size={16} />
            Árvore de habilidades
            <ChevronDown size={16} />
          </summary>
          <div className="options">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="atree-focus" className="text-[13px] font-medium text-[var(--ink-secondary)]">
                  Otimizar árvore
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={config.optimizeAbilityTree !== false}
                    onChange={(e) => onChange({ ...config, optimizeAbilityTree: e.target.checked })}
                  />
                  <span>{config.optimizeAbilityTree !== false ? 'Ativa' : 'Inativa'}</span>
                </label>
              </div>
              {config.optimizeAbilityTree !== false && (
                <select
                  id="atree-focus"
                  aria-label="Prioridade da árvore"
                  value={config.abilityTreeFocusArchetype || 'auto'}
                  onChange={(e) => onChange({ ...config, abilityTreeFocusArchetype: e.target.value })}
                  className="field-input"
                >
                  <option value="auto">Automático (melhor ramo para os pesos)</option>
                  {classTreeArchetypes.map((arch) => (
                    <option key={arch} value={arch}>
                      Priorizar {arch}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </details>
        {/* Constraints */}
        <details>
          <summary>
            <Shield size={16} />
            Restrições mínimas
            <ChevronDown size={16} />
          </summary>
          <div className="options">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 text-[13px] text-[var(--muted)]">
                <span className="flex items-center justify-between">
                  <span>EHP</span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        constraints: {
                          ...config.constraints,
                          minEhp: getSuggestedMinEhp(config.level),
                        },
                      })
                    }
                    className="cursor-pointer text-[13px] font-medium text-[var(--action)] hover:underline"
                  >
                    Auto
                  </button>
                </span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={config.constraints.minEhp}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      constraints: {
                        ...config.constraints,
                        minEhp: Math.max(0, Number(e.target.value) || 0),
                      },
                    })
                  }
                  className="field-input font-mono-num"
                />
              </label>

              <label className="space-y-1 text-[13px] text-[var(--muted)]">
                <span>Mana/s</span>
                <input
                  type="number"
                  step={1}
                  value={config.constraints.minManaRegen}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      constraints: { ...config.constraints, minManaRegen: Number(e.target.value) || 0 },
                    })
                  }
                  className="field-input font-mono-num"
                />
              </label>

              <label className="space-y-1 text-[13px] text-[var(--muted)]">
                <span>Velocidade (%)</span>
                <input
                  type="number"
                  step={5}
                  value={config.constraints.minWalkSpeed}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      constraints: { ...config.constraints, minWalkSpeed: Number(e.target.value) || 0 },
                    })
                  }
                  className="field-input font-mono-num"
                />
              </label>

              <label className="space-y-1 text-[13px] text-[var(--muted)]">
                <span>XP bônus (%)</span>
                <input
                  type="number"
                  step={10}
                  value={config.constraints.minXpBonus}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      constraints: { ...config.constraints, minXpBonus: Number(e.target.value) || 0 },
                    })
                  }
                  className="field-input font-mono-num"
                />
              </label>
            </div>
          </div>
        </details>

        {/* Filters & Powders */}
        <details>
          <summary>
            <ListFilter size={16} />
            Filtros e powders
            <ChevronDown size={16} />
          </summary>
          <div className="options">
            <div className="grid grid-cols-2 gap-y-2 gap-x-2 text-[13px] text-[var(--ink-secondary)]">
              {(
                [
                  ['allowMythic', 'Mythics'],
                  ['allowFabled', 'Fabled'],
                  ['allowUntradable', 'Untradables'],
                  ['allowQuest', 'Quest'],
                  ['allowDungeon', 'Dungeon'],
                  ['usePowders', 'Powders'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.filters[key]}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        filters: { ...config.filters, [key]: e.target.checked },
                      })
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {config.filters.usePowders && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[13px] text-[var(--muted)]">Tier máximo</span>
                <div className="flex gap-1">
                  {([4, 5, 6] as const).map((tier) => (
                    <button
                      key={tier}
                      aria-pressed={config.filters.maxPowderTier === tier}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...config,
                          filters: { ...config.filters, maxPowderTier: tier },
                        })
                      }
                      className={`h-7 px-2.5 rounded-[var(--r-sm)] border font-mono-num text-[13px] font-medium cursor-pointer transition ${
                        config.filters.maxPowderTier === tier
                          ? 'border-[var(--action)] bg-[var(--action-tint)] text-[var(--ink)]'
                          : 'border-[var(--line)] bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      T{tier}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </details>

        {/* Item Locking */}
        <details>
          <summary>
            <Lock size={16} />
            Itens travados ({lockedCount})<ChevronDown size={16} />
          </summary>
          <div className="options">
            <div className="flex items-center justify-between">
              {lockedCount > 0 && (
                <button
                  type="button"
                  onClick={() => onChange({ ...config, lockedItems: {} })}
                  className="flex cursor-pointer items-center gap-1 text-[13px] text-[var(--muted)] hover:text-[var(--ink)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Limpar
                </button>
              )}
            </div>

            <div className="flex gap-1.5">
              <select
                aria-label="Slot para travar"
                value={lockSlot}
                onChange={(e) => {
                  setLockSlot(e.target.value as EquipSlot);
                  setLockSearch('');
                }}
                className="field-input !w-28"
              >
                {EQUIP_SLOTS.map((s) => (
                  <option key={s} value={s}>
                    {SLOT_LABELS[s]}
                  </option>
                ))}
              </select>
              <input
                type="search"
                placeholder="Buscar item..."
                aria-label="Buscar item"
                value={lockSearch}
                onChange={(e) => setLockSearch(e.target.value)}
                className="field-input flex-1"
              />
            </div>

            <select
              aria-label="Selecionar item travado"
              value={config.lockedItems[lockSlot] || ''}
              onChange={(e) => {
                const val = e.target.value;
                const nextLocked = { ...config.lockedItems };
                if (!val) delete nextLocked[lockSlot];
                else nextLocked[lockSlot] = val;
                onChange({ ...config, lockedItems: nextLocked });
              }}
              className="field-input"
            >
              <option value="">Livre (otimizar automaticamente)</option>
              {lockedItem && !lockableItems.includes(lockedItem) && (
                <option value={lockedItem.id}>{lockedItem.name}</option>
              )}
              {lockableItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name} (Lv. {it.level} · {it.tier})
                </option>
              ))}
            </select>

            {lockedCount > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {EQUIP_SLOTS.filter((s) => config.lockedItems[s]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      const next = { ...config.lockedItems };
                      delete next[s];
                      onChange({ ...config, lockedItems: next });
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--r-sm)] border border-[var(--action)] bg-[var(--action-tint)] px-2.5 py-1 text-[13px] text-[var(--ink)]"
                    title="Clique para destravar"
                  >
                    <Unlock className="h-3.5 w-3.5 text-[var(--action)]" />
                    <span>
                      {SLOT_LABELS[s]}: {db?.items.find((it) => it.id === config.lockedItems[s])?.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </details>
      </div>
      <div className="run">
        {!!invalidLocks?.length && (
          <p role="alert">
            Destrave os itens incompatíveis com a classe ou nível (
            {invalidLocks.map((it) => it.name).join(', ')}).
          </p>
        )}
        <button
          type="button"
          onClick={onRun}
          disabled={isRunning || !db || !!invalidLocks?.length}
          className="btn-primary w-full"
        >
          <Zap size={18} fill="currentColor" />
          {isRunning ? 'Calculando…' : 'Otimizar build'}
          {pending && !isRunning && <i />}
        </button>
      </div>
    </aside>
  );
}
