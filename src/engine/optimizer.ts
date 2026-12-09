import { optimizeAbilityTree } from './abilityTree';
import {
  ATTACK_SPEED_MULT,
  CLASS_INFO,
  EQUIP_SLOTS,
  getSkillPointBudget,
  SKILL_RAW_ID_KEYS,
} from './constants';
import { evaluateBuild, getCanonicalBuildId } from './evaluator';
import { resolveIdValue } from './skillPoints';
import type {
  EquipSlot,
  EvaluatedBuild,
  OptimizationConfig,
  OptimizationResult,
  RawItemSlot,
  RollMode,
  WynnDatabase,
  WynnItem,
} from './types';

export interface ProgressCallback {
  (update: { phase: string; percent: number; evaluations: number }): void;
}

const RAW_SLOTS: RawItemSlot[] = [
  'helmet',
  'chestplate',
  'leggings',
  'boots',
  'ring',
  'bracelet',
  'necklace',
  'weapon',
];

function slotToRaw(slot: EquipSlot): RawItemSlot {
  return slot === 'ring1' || slot === 'ring2' ? 'ring' : slot;
}

/**
 * Filters database items eligible for the given class, level, and user filter settings.
 */
export function filterEligibleItems(
  db: WynnDatabase,
  config: OptimizationConfig
): Record<RawItemSlot, WynnItem[]> {
  const bySlot: Record<RawItemSlot, WynnItem[]> = {
    helmet: [],
    chestplate: [],
    leggings: [],
    boots: [],
    ring: [],
    bracelet: [],
    necklace: [],
    weapon: [],
  };

  const weaponSubType = CLASS_INFO[config.wynnClass].weaponSubType;
  const lockedSet = new Set(Object.values(config.lockedItems).filter(Boolean));
  const spBudget = getSkillPointBudget(config.level);

  for (const item of db.items) {
    const isLocked = lockedSet.has(item.id);
    if (!isLocked) {
      if (item.level > config.level) continue;
      if (item.type === 'weapon') {
        if (item.subType !== weaponSubType) continue;
      } else if (item.classReq && item.classReq !== config.wynnClass) {
        continue;
      }
      if (!config.filters.allowMythic && item.tier === 'mythic') continue;
      if (!config.filters.allowFabled && item.tier === 'fabled') continue;
      if (!config.filters.allowUntradable && item.restriction === 'untradable') continue;
      if (!config.filters.allowQuest && item.restriction === 'quest') continue;
      if (!config.filters.allowDungeon && item.dropRestriction === 'dungeon') continue;

      // Quick infeasibility reject: if single item requires > 100 in any stat or > budget + 50 total
      if (item.reqs) {
        const reqSum = item.reqs[0] + item.reqs[1] + item.reqs[2] + item.reqs[3] + item.reqs[4];
        if (reqSum > spBudget + 60) continue;
      }
    }
    bySlot[item.slot].push(item);
  }

  return bySlot;
}

interface ItemFeatureVec {
  item: WynnItem;
  offense: number;
  defense: number;
  sustain: number;
  xp: number;
  ws: number;
  spNet: number;
  combined: number;
}

function scoreItemFeatures(
  item: WynnItem,
  config: OptimizationConfig,
  rollMode: RollMode
): ItemFeatureVec {
  const g = (k: string) => resolveIdValue(item.ids[k], rollMode);

  let offense = 0;
  if (item.type === 'weapon') {
    const avg = (r?: [number, number]) => (r ? (r[0] + r[1]) * 0.5 : 0);
    const baseDmg =
      avg(item.base?.nDmg) +
      avg(item.base?.eDmg) +
      avg(item.base?.tDmg) +
      avg(item.base?.wDmg) +
      avg(item.base?.fDmg) +
      avg(item.base?.aDmg);
    const speedMult = ATTACK_SPEED_MULT[item.attackSpeed || 'normal'];
    const powderBonus = config.filters.usePowders ? item.powderSlots * 20 : 0;
    offense =
      (baseDmg + powderBonus) * speedMult * (1 + (g('spellDamage') + g('mainAttackDamage') + g('damage')) / 200) +
      g('rawSpellDamage') * 0.6 +
      g('rawMainAttackDamage') * 0.6;
  } else {
    const spellPart =
      (g('spellDamage') + g('damage') + g('elementalSpellDamage') + g('elementalDamage') * 0.7) * 14 +
      g('rawSpellDamage') * 1.4 +
      g('rawElementalSpellDamage') * 1.1 +
      (g('earthDamage') + g('thunderDamage') + g('waterDamage') + g('fireDamage') + g('airDamage')) * 3.5;
    const meleePart =
      (g('mainAttackDamage') + g('damage') + g('elementalMainAttackDamage') + g('elementalDamage') * 0.7) * 14 +
      g('rawMainAttackDamage') * 1.4 +
      g('rawAttackSpeed') * 180 +
      g('poison') * 0.12;
    offense =
      config.playstyle === 'spell'
        ? spellPart + meleePart * 0.1
        : config.playstyle === 'melee'
          ? meleePart + spellPart * 0.1
          : (spellPart + meleePart) * 0.6;
  }

  const defSp = g('rawDefence') + g('rawAgility');
  const defense = (item.base?.hp || 0) + g('rawHealth') + defSp * 85;

  const sustain =
    g('manaRegen') * 25 +
    g('manaSteal') * 22 +
    g('lifeSteal') * 0.7 +
    g('healthRegenRaw') * 0.9 +
    g('healthRegen') * 5 -
    (g('raw1stSpellCost') + g('raw2ndSpellCost') + g('raw3rdSpellCost') + g('raw4thSpellCost')) * 35;

  const xp = g('combatExperience');
  const ws = g('walkSpeed');

  const spBonus = SKILL_RAW_ID_KEYS.reduce((acc, k) => acc + g(k), 0);
  const spReq = item.reqs
    ? item.reqs[0] + item.reqs[1] + item.reqs[2] + item.reqs[3] + item.reqs[4]
    : 0;
  const spNet = spBonus * 2 - spReq * 0.35;

  const w = config.weights;
  const combined =
    offense * (w.dps / 100) +
    defense * 0.25 * (w.ehp / 100) +
    sustain * 1.2 * (w.sustain / 100) +
    xp * 18 * (w.xpBonus / 100) +
    ws * 14 * (w.walkSpeed / 100) +
    spNet * 4;

  return { item, offense, defense, sustain, xp, ws, spNet, combined };
}

/**
 * Phase 1: Pareto Dominance Pruning per slot.
 * Keeps non-dominated items across active objectives + top specialists per dimension + set pieces.
 */
export function pruneCandidatesForSlot(
  items: WynnItem[],
  config: OptimizationConfig,
  setsDb: WynnDatabase['sets'],
  lockedIds: Set<string>,
  maxCandidates = 34
): WynnItem[] {
  if (items.length <= maxCandidates) return [...items];

  const vecs = items.map((it) => scoreItemFeatures(it, config, config.rollMode));
  const selected = new Map<string, WynnItem>();

  // 1. Always keep locked items
  for (const it of items) {
    if (lockedIds.has(it.id)) selected.set(it.id, it);
  }

  // 2. Always keep top items per objective dimension
  const takeTop = (arr: ItemFeatureVec[], key: keyof ItemFeatureVec, count: number) => {
    const sorted = [...arr].sort((a, b) => (b[key] as number) - (a[key] as number));
    for (let i = 0; i < Math.min(count, sorted.length); i++) {
      selected.set(sorted[i].item.id, sorted[i].item);
    }
  };

  takeTop(vecs, 'combined', 12);
  if (config.weights.dps > 0) takeTop(vecs, 'offense', 8);
  if (config.weights.ehp > 0 || config.constraints.minEhp > 0) takeTop(vecs, 'defense', 6);
  if (config.weights.sustain > 0 || config.constraints.minManaRegen > -10) takeTop(vecs, 'sustain', 6);
  if (config.weights.xpBonus > 0 || config.constraints.minXpBonus > 0) takeTop(vecs, 'xp', 5);
  if (config.weights.walkSpeed > 0 || config.constraints.minWalkSpeed > 0) takeTop(vecs, 'ws', 5);
  takeTop(vecs, 'spNet', 4); // SP-positive / low-req items for SP feasibility

  // 3. Preserve notable Set pieces (e.g. Morph, Cosmic, Snail) that have real bonuses
  for (const v of vecs) {
    if (v.item.sets?.length) {
      const hasUsefulSet = v.item.sets.some((s) => setsDb[s] && setsDb[s].bonuses.length >= 2);
      if (hasUsefulSet && selected.size < maxCandidates + 10) {
        // Keep highest-level or Morph pieces
        if (v.item.sets.includes('Morph') || v.combined > 0) {
          selected.set(v.item.id, v.item);
        }
      }
    }
  }

  // 4. Add Pareto-nondominated items on [offense, defense, sustain, xp, ws]
  const activeDims: Array<keyof ItemFeatureVec> = [];
  if (config.weights.dps > 0) activeDims.push('offense');
  if (config.weights.ehp > 0 || config.constraints.minEhp > 0) activeDims.push('defense');
  if (config.weights.sustain > 0) activeDims.push('sustain');
  if (config.weights.xpBonus > 0) activeDims.push('xp');
  if (config.weights.walkSpeed > 0) activeDims.push('ws');
  if (activeDims.length === 0) activeDims.push('offense', 'defense');

  const topPool = [...vecs]
    .sort((a, b) => b.combined - a.combined)
    .slice(0, Math.min(120, vecs.length));

  for (const cand of topPool) {
    if (selected.size >= maxCandidates + 12) break;
    let dominated = false;
    for (const other of topPool) {
      if (other === cand) continue;
      let allGe = true;
      let anyGt = false;
      for (const dim of activeDims) {
        const ov = other[dim] as number;
        const cv = cand[dim] as number;
        if (ov < cv) {
          allGe = false;
          break;
        }
        if (ov > cv) anyGt = true;
      }
      if (allGe && anyGt && other.spNet >= cand.spNet) {
        dominated = true;
        break;
      }
    }
    if (!dominated) {
      selected.set(cand.item.id, cand.item);
    }
  }

  return Array.from(selected.values());
}

/**
 * Checks if build A Pareto-dominates build B across active objectives.
 */
function dominates(a: EvaluatedBuild, b: EvaluatedBuild, config: OptimizationConfig): boolean {
  if (a.constraintsMet && !b.constraintsMet) return true;
  if (!a.constraintsMet && b.constraintsMet) return false;

  const dims: Array<(x: EvaluatedBuild) => number> = [];
  if (config.weights.dps > 0) dims.push((x) => x.metrics.dps);
  if (config.weights.ehp > 0 || config.constraints.minEhp > 0) dims.push((x) => x.metrics.ehp);
  if (config.weights.sustain > 0) dims.push((x) => x.metrics.sustainScore);
  if (config.weights.xpBonus > 0) dims.push((x) => x.metrics.xpBonus);
  if (config.weights.walkSpeed > 0) dims.push((x) => x.metrics.walkSpeed);

  if (dims.length < 2) {
    // Always include DPS and EHP for a meaningful Pareto frontier
    dims.push((x) => x.metrics.dps, (x) => x.metrics.ehp);
  }

  let allGe = true;
  let anyGt = false;
  for (const fn of dims) {
    const va = fn(a);
    const vb = fn(b);
    if (va < vb - 1e-6) {
      allGe = false;
      break;
    }
    if (va > vb + 1e-6) anyGt = true;
  }
  return allGe && anyGt;
}

function extractParetoFront(
  builds: EvaluatedBuild[],
  config: OptimizationConfig
): EvaluatedBuild[] {
  const unique = new Map<string, EvaluatedBuild>();
  for (const b of builds) {
    if (!unique.has(b.id)) unique.set(b.id, b);
  }
  const pool = Array.from(unique.values());
  const feasible = pool.filter((b) => b.constraintsMet);
  const source = feasible.length > 0 ? feasible : pool;

  const front: EvaluatedBuild[] = [];
  for (const cand of source) {
    let isDominated = false;
    for (const other of source) {
      if (other.id === cand.id) continue;
      if (dominates(other, cand, config)) {
        isDominated = true;
        break;
      }
    }
    if (!isDominated) {
      front.push({ ...cand, paretoRank: 1 });
    }
  }

  front.sort((a, b) => b.score - a.score);
  return front.slice(0, 24);
}

/**
 * Seeded PRNG (Mulberry32) for deterministic, reproducible optimization runs.
 */
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Main hybrid optimization engine:
 * 1. Eligibility filter + Pareto item pruning per slot
 * 2. Diverse multi-objective + Set-aware seeding
 * 3. Evolutionary / Beam search with SP-repair and Set mutations
 * 4. 1-opt Coordinate Ascent local polish on top + Pareto builds
 */
export function runOptimization(
  db: WynnDatabase,
  config: OptimizationConfig,
  onProgress?: ProgressCallback
): OptimizationResult {
  const startTime = performance.now();
  let evaluationsCount = 0;

  onProgress?.({ phase: 'Otimizando Ability Tree e podando itens (Pareto)...', percent: 5, evaluations: 0 });

  const abilityTree =
    config.optimizeAbilityTree !== false
      ? optimizeAbilityTree(db.atrees?.[config.wynnClass], config)
      : null;
  const treeMods = abilityTree?.modifiers;

  const eligibleBySlot = filterEligibleItems(db, config);
  const eligibleCounts = {} as Record<RawItemSlot, number>;
  const prunedBySlot = {} as Record<RawItemSlot, WynnItem[]>;
  const prunedCounts = {} as Record<RawItemSlot, number>;
  const lockedIds = new Set(Object.values(config.lockedItems).filter((v): v is string => Boolean(v)));

  for (const slot of RAW_SLOTS) {
    eligibleCounts[slot] = eligibleBySlot[slot].length;
    prunedBySlot[slot] = pruneCandidatesForSlot(
      eligibleBySlot[slot],
      config,
      db.sets,
      lockedIds,
      slot === 'weapon' ? 28 : 34
    );
    prunedCounts[slot] = prunedBySlot[slot].length;
  }

  // Check if any slot has 0 eligible items
  for (const slot of RAW_SLOTS) {
    if (prunedBySlot[slot].length === 0) {
      return {
        bestBuild: null,
        paretoFront: [],
        topBuilds: [],
        abilityTree,
        stats: {
          totalItemsInDb: db.items.length,
          eligibleItemsBySlot: eligibleCounts,
          prunedItemsBySlot: prunedCounts,
          evaluationsCount: 0,
          durationMs: performance.now() - startTime,
        },
      };
    }
  }

  // Resolve locked items per EquipSlot
  const lockedMap: Partial<Record<EquipSlot, WynnItem>> = {};
  for (const slot of EQUIP_SLOTS) {
    const lockedId = config.lockedItems[slot];
    if (lockedId) {
      const found = db.items.find((i) => i.id === lockedId);
      if (found) lockedMap[slot] = found;
    }
  }

  const cache = new Map<string, EvaluatedBuild>();
  const evalCached = (slots: Record<EquipSlot, WynnItem>, fast = true): EvaluatedBuild => {
    const key = getCanonicalBuildId(slots);
    const hit = cache.get(key);
    if (hit) return hit;
    evaluationsCount++;
    const res = evaluateBuild(slots, config, db.sets, fast, treeMods);
    cache.set(key, res);
    return res;
  };

  const rng = createRng(config.level * 9973 + config.wynnClass.charCodeAt(0) * 131);

  const pickSlotItem = (slot: EquipSlot, index?: number): WynnItem => {
    if (lockedMap[slot]) return lockedMap[slot]!;
    const pool = prunedBySlot[slotToRaw(slot)];
    const idx = index !== undefined ? index % pool.length : Math.floor(rng() * pool.length);
    return pool[idx];
  };

  onProgress?.({ phase: 'Gerando sementes multi-objetivo e sets...', percent: 15, evaluations: evaluationsCount });

  // Phase 2A: Build initial diverse population
  const population: EvaluatedBuild[] = [];
  const addToPop = (slots: Record<EquipSlot, WynnItem>) => {
    const ev = evalCached(slots, true);
    population.push(ev);
  };

  // Seed 1: Top-ranked candidates across different weapons
  const topWeapons = lockedMap.weapon
    ? [lockedMap.weapon]
    : prunedBySlot.weapon.slice(0, Math.min(10, prunedBySlot.weapon.length));

  for (let wi = 0; wi < topWeapons.length; wi++) {
    const slots = {} as Record<EquipSlot, WynnItem>;
    for (const s of EQUIP_SLOTS) {
      slots[s] = s === 'weapon' ? topWeapons[wi] : pickSlotItem(s, wi % 4);
    }
    addToPop(slots);
  }

  // Seed 2: Set-focused seeds (e.g., Morph or any set with >= 3 eligible pieces)
  const setPiecesByName = new Map<string, WynnItem[]>();
  for (const slot of RAW_SLOTS) {
    if (slot === 'weapon') continue;
    for (const it of prunedBySlot[slot]) {
      if (!it.sets) continue;
      for (const sName of it.sets) {
        const list = setPiecesByName.get(sName) || [];
        list.push(it);
        setPiecesByName.set(sName, list);
      }
    }
  }
  for (const [, pieces] of setPiecesByName.entries()) {
    if (pieces.length < 3) continue;
    const slots = {} as Record<EquipSlot, WynnItem>;
    for (const s of EQUIP_SLOTS) slots[s] = pickSlotItem(s, 0);
    for (const p of pieces) {
      if (p.slot === 'ring') {
        if (!lockedMap.ring1 && slots.ring1.id !== p.id) slots.ring1 = p;
        else if (!lockedMap.ring2 && slots.ring2.id !== p.id) slots.ring2 = p;
      } else if (!lockedMap[p.slot as EquipSlot]) {
        slots[p.slot as EquipSlot] = p;
      }
    }
    addToPop(slots);
  }

  // Seed 3: Random diverse builds
  const popSize = config.beamWidth ?? 44;
  while (population.length < popSize) {
    const slots = {} as Record<EquipSlot, WynnItem>;
    for (const s of EQUIP_SLOTS) slots[s] = pickSlotItem(s);
    addToPop(slots);
  }

  // Phase 2B: Evolutionary + Guided Mutation Search
  const generations = config.generations ?? 36;
  const unlockedSlots = EQUIP_SLOTS.filter((s) => !lockedMap[s]);
  const allSeen: EvaluatedBuild[] = [...population];

  let currentPop = population;

  for (let gen = 0; gen < generations; gen++) {
    currentPop.sort((a, b) => b.score - a.score);
    const front = extractParetoFront(currentPop, config);

    // Elites: top scalar builds + Pareto front members
    const eliteMap = new Map<string, EvaluatedBuild>();
    for (const b of currentPop.slice(0, Math.ceil(popSize * 0.35))) eliteMap.set(b.id, b);
    for (const b of front.slice(0, Math.ceil(popSize * 0.3))) eliteMap.set(b.id, b);
    const elites = Array.from(eliteMap.values());

    const nextPop: EvaluatedBuild[] = [...elites];

    while (nextPop.length < popSize && unlockedSlots.length > 0) {
      const p1 = elites[Math.floor(rng() * elites.length)];
      const p2 = elites[Math.floor(rng() * elites.length)];
      const childSlots = { ...p1.slots };

      // Uniform crossover
      for (const s of unlockedSlots) {
        if (rng() < 0.45) childSlots[s] = p2.slots[s];
      }

      // Mutation (1 or 2 slots)
      const mutCount = rng() < 0.35 ? 2 : 1;
      for (let m = 0; m < mutCount; m++) {
        const targetSlot = unlockedSlots[Math.floor(rng() * unlockedSlots.length)];
        const pool = prunedBySlot[slotToRaw(targetSlot)];

        // SP-repair heuristic: if parent wasn't feasible, prefer low-req / SP-positive item
        if (!p1.sp.feasible && rng() < 0.5) {
          const lowReq = pool.filter(
            (it) => !it.reqs || it.reqs[0] + it.reqs[1] + it.reqs[2] + it.reqs[3] + it.reqs[4] < 40
          );
          if (lowReq.length > 0) {
            childSlots[targetSlot] = lowReq[Math.floor(rng() * lowReq.length)];
            continue;
          }
        }
        childSlots[targetSlot] = pool[Math.floor(rng() * pool.length)];
      }

      const ev = evalCached(childSlots, true);
      nextPop.push(ev);
      allSeen.push(ev);
    }

    currentPop = nextPop;

    if (gen % 4 === 0 || gen === generations - 1) {
      const pct = 15 + Math.round(((gen + 1) / generations) * 55);
      onProgress?.({
        phase: `Busca evolutiva multi-objetivo (geração ${gen + 1}/${generations})...`,
        percent: pct,
        evaluations: evaluationsCount,
      });
    }
  }

  // Phase 2C: Coordinate Ascent (1-opt local search) on Top Builds & Pareto Front
  onProgress?.({
    phase: 'Refinamento local (Coordinate Ascent) nas melhores builds...',
    percent: 74,
    evaluations: evaluationsCount,
  });

  currentPop.sort((a, b) => b.score - a.score);
  const paretoSeeds = extractParetoFront(allSeen, config).slice(0, 8);
  const polishTargetsMap = new Map<string, EvaluatedBuild>();
  for (const b of currentPop.slice(0, 6)) polishTargetsMap.set(b.id, b);
  for (const b of paretoSeeds) polishTargetsMap.set(b.id, b);

  const polished: EvaluatedBuild[] = [];
  const targets = Array.from(polishTargetsMap.values());

  for (let ti = 0; ti < targets.length; ti++) {
    let best = targets[ti];
    for (let pass = 0; pass < 2; pass++) {
      let improved = false;
      for (const slot of unlockedSlots) {
        const pool = prunedBySlot[slotToRaw(slot)];
        for (const cand of pool) {
          if (cand.id === best.slots[slot].id) continue;
          const nextSlots = { ...best.slots, [slot]: cand };
          const ev = evalCached(nextSlots, true);
          allSeen.push(ev);
          if (ev.score > best.score + 1e-6) {
            best = ev;
            improved = true;
          }
        }
      }
      if (!improved) break;
    }
    // Re-evaluate final polished build with full powder/SP precision
    const fullEval = evaluateBuild(best.slots, config, db.sets, false, treeMods);
    evaluationsCount++;
    polished.push(fullEval);
    allSeen.push(fullEval);

    const pct = 74 + Math.round(((ti + 1) / Math.max(1, targets.length)) * 22);
    onProgress?.({
      phase: `Refinamento local (${ti + 1}/${targets.length})...`,
      percent: pct,
      evaluations: evaluationsCount,
    });
  }

  // Final ranking & Pareto extraction
  const uniqueFinal = new Map<string, EvaluatedBuild>();
  for (const b of [...polished, ...allSeen]) {
    const prev = uniqueFinal.get(b.id);
    if (!prev || b.score > prev.score) uniqueFinal.set(b.id, b);
  }
  const allUnique = Array.from(uniqueFinal.values()).sort((a, b) => b.score - a.score);

  const paretoFront = extractParetoFront(allUnique, config).map((b) =>
    evaluateBuild(b.slots, config, db.sets, false, treeMods)
  );
  paretoFront.sort((a, b) => b.score - a.score);

  const topBuilds = allUnique
    .slice(0, 12)
    .map((b) => evaluateBuild(b.slots, config, db.sets, false, treeMods))
    .sort((a, b) => b.score - a.score);

  const bestBuild = topBuilds[0] || null;

  onProgress?.({ phase: 'Concluído!', percent: 100, evaluations: evaluationsCount });

  return {
    bestBuild,
    paretoFront,
    topBuilds,
    abilityTree,
    stats: {
      totalItemsInDb: db.items.length,
      eligibleItemsBySlot: eligibleCounts,
      prunedItemsBySlot: prunedCounts,
      evaluationsCount,
      durationMs: Math.round(performance.now() - startTime),
    },
  };
}
