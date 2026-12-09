export type WynnClass = 'mage' | 'archer' | 'warrior' | 'assassin' | 'shaman';

export type EquipSlot =
  | 'helmet'
  | 'chestplate'
  | 'leggings'
  | 'boots'
  | 'ring1'
  | 'ring2'
  | 'bracelet'
  | 'necklace'
  | 'weapon';

export type RawItemSlot =
  | 'helmet'
  | 'chestplate'
  | 'leggings'
  | 'boots'
  | 'ring'
  | 'bracelet'
  | 'necklace'
  | 'weapon';

export type ItemTier = 'normal' | 'unique' | 'rare' | 'legendary' | 'fabled' | 'mythic';

export type AttackSpeed =
  | 'superSlow'
  | 'verySlow'
  | 'slow'
  | 'normal'
  | 'fast'
  | 'veryFast'
  | 'superFast';

export type ElementType = 'earth' | 'thunder' | 'water' | 'fire' | 'air';

export type RollMode = 'max' | 'average';

export type Playstyle = 'spell' | 'melee' | 'hybrid';

export type SkillTuple = [number, number, number, number, number]; // STR, DEX, INT, DEF, AGI

export type IdRange = number | [number, number, number]; // fixed | [min, raw, max]

export interface ItemBaseStats {
  hp?: number;
  nDmg?: [number, number];
  eDmg?: [number, number];
  tDmg?: [number, number];
  wDmg?: [number, number];
  fDmg?: [number, number];
  aDmg?: [number, number];
  eDef?: number;
  tDef?: number;
  wDef?: number;
  fDef?: number;
  aDef?: number;
}

export interface WynnItem {
  id: string;
  name: string;
  type: 'weapon' | 'armour' | 'accessory';
  slot: RawItemSlot;
  subType: string;
  tier: ItemTier;
  level: number;
  classReq?: WynnClass;
  reqs?: SkillTuple;
  restriction: 'none' | 'untradable' | 'quest';
  dropRestriction: string;
  powderSlots: number;
  attackSpeed?: AttackSpeed;
  sets?: string[];
  base?: ItemBaseStats;
  ids: Record<string, IdRange>;
}

export interface SetDef {
  items: string[];
  bonuses: Array<Record<string, number>>;
}

export interface AbilityNodeEffect {
  type: string;
  name?: string;
  cost?: number;
  base_spell?: number;
  target_part?: string;
  multipliers?: number[];
  bonuses?: Array<{ type?: string; name?: string; value?: number }>;
  parts?: Array<{ name?: string; multipliers?: number[]; hits?: Record<string, number> }>;
}

export interface AbilityNode {
  id: number;
  name: string;
  desc: string;
  cost: number;
  row: number;
  col: number;
  parents: number[];
  dependencies: number[];
  blockers: number[];
  archetype?: string;
  archetypeReq?: number;
  archetypeReqName?: string;
  minLevel?: number;
  baseAbil?: number;
  effects: AbilityNodeEffect[];
  properties: Record<string, unknown>;
}

export interface AbilityTreeModifiers {
  spellMultBonus: number;
  meleeMultBonus: number;
  spellCostDelta: number;
  manaPerSecBonus: number;
  ehpMultFactor: number;
  walkSpeedBonus: number;
  elemConversions: Partial<Record<ElementType, number>>;
}

export interface AbilityUnlockStep {
  step: number;
  unlockLevel: number;
  apBudgetAtLevel: number;
  apSpentAfter: number;
  nodeId: number;
  nodeName: string;
  cost: number;
  archetype?: string;
  savedApFromPrev?: boolean;
}

export interface AbilityTreeSolution {
  wynnClass: WynnClass;
  level: number;
  apBudget: number;
  apUsed: number;
  selectedNodeIds: number[];
  unlockOrder: AbilityUnlockStep[];
  dominantArchetype: string;
  archetypeCounts: Record<string, number>;
  modifiers: AbilityTreeModifiers;
  score: number;
  valid: boolean;
}

export interface WynnDatabase {
  meta: {
    syncedAt: string;
    source: string;
    setsVersion: string;
    itemCount: number;
    setCount: number;
    atreeNodeCount?: number;
    maxLevel: number;
  };
  sets: Record<string, SetDef>;
  atrees?: Partial<Record<WynnClass, AbilityNode[]>>;
  items: WynnItem[];
}

export interface ArchetypePreset {
  id: string;
  name: string;
  wynnClass: WynnClass;
  playstyle: Playstyle;
  description: string;
  /** Primary spell total damage multiplier (e.g. 2.5 = 250% weapon damage) */
  spellMult: number;
  /** Element conversion on primary spell (e.g. { water: 0.3, fire: 0.3 }) */
  spellConversions: Partial<Record<ElementType, number>>;
  /** Average primary spell casts per second in rotation */
  castsPerSecond: number;
  /** Base mana cost of primary spell before INT/IDs */
  baseSpellCost: number;
  /** Spell slot index (1..4) used for cost IDs */
  primarySpellSlot: 1 | 2 | 3 | 4;
  /** Melee damage multiplier (for melee/hybrid archetypes) */
  meleeMult: number;
  /** EHP multiplier from archetype passives (e.g. Paladin / Light Bender) */
  ehpMult: number;
}

export interface BuildWeights {
  dps: number; // 0..100
  ehp: number; // 0..100
  sustain: number; // 0..100
  xpBonus: number; // 0..100
  walkSpeed: number; // 0..100
}

export interface BuildConstraints {
  minEhp: number;
  minManaRegen: number; // net mana/sec or raw MR+MS threshold
  minWalkSpeed: number; // e.g. -50..150
  minXpBonus: number;
}

export interface BuildFilters {
  allowMythic: boolean;
  allowFabled: boolean;
  allowUntradable: boolean;
  allowQuest: boolean;
  allowDungeon: boolean;
  usePowders: boolean;
  maxPowderTier: 4 | 5 | 6;
  allowNoMajorNegativeHp: boolean;
}

export interface OptimizationConfig {
  wynnClass: WynnClass;
  level: number;
  archetypeId: string;
  playstyle: Playstyle;
  customSpellMult?: number;
  optimizeAbilityTree?: boolean;
  abilityTreeFocusArchetype?: 'auto' | string;
  rollMode: RollMode;
  weights: BuildWeights;
  constraints: BuildConstraints;
  filters: BuildFilters;
  lockedItems: Partial<Record<EquipSlot, string>>;
  beamWidth?: number;
  generations?: number;
}

export interface PowderAssignment {
  weapon: Array<{ element: ElementType; tier: 4 | 5 | 6 }>;
  armour: Partial<Record<'helmet' | 'chestplate' | 'leggings' | 'boots', Array<{ element: ElementType; tier: 4 | 5 | 6 }>>>;
}

export interface SkillPointSolution {
  feasible: boolean;
  budget: number;
  assigned: SkillTuple;
  bonus: SkillTuple;
  total: SkillTuple;
  totalAssigned: number;
  equipOrder: EquipSlot[];
  deficit: number; // 0 if feasible, otherwise missing SP
}

export interface BuildMetrics {
  dps: number;
  spellDps: number;
  meleeDps: number;
  spellHit: number;
  meleeHit: number;
  effectiveAttackSpeed: AttackSpeed;
  attacksPerSec: number;
  hp: number;
  ehp: number;
  defReductionPct: number;
  agiDodgePct: number;
  manaRegen: number; // /5s
  manaSteal: number; // /3s
  netManaPerSec: number;
  spellCost: number;
  lifeSteal: number; // /3s
  hprEffective: number; // /s
  sustainScore: number;
  xpBonus: number;
  walkSpeed: number;
  lootBonus: number;
}

export interface ActiveSetInfo {
  name: string;
  count: number;
  bonuses: Record<string, number>;
}

export interface EvaluatedBuild {
  id: string;
  slots: Record<EquipSlot, WynnItem>;
  powders: PowderAssignment;
  sp: SkillPointSolution;
  activeSets: ActiveSetInfo[];
  metrics: BuildMetrics;
  constraintsMet: boolean;
  score: number;
  paretoRank: number;
}

export interface OptimizationStats {
  totalItemsInDb: number;
  eligibleItemsBySlot: Record<RawItemSlot, number>;
  prunedItemsBySlot: Record<RawItemSlot, number>;
  evaluationsCount: number;
  durationMs: number;
}

export interface OptimizationResult {
  bestBuild: EvaluatedBuild | null;
  paretoFront: EvaluatedBuild[];
  topBuilds: EvaluatedBuild[];
  abilityTree: AbilityTreeSolution | null;
  stats: OptimizationStats;
}
