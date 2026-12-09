import type {
  AbilityNode,
  AbilityTreeModifiers,
  AbilityTreeSolution,
  AbilityUnlockStep,
  ElementType,
  OptimizationConfig,
} from './types';

/**
 * Official Wynncraft Ability Points (AP) gained by combat level (1 -> 1 AP, 104+ -> 45 AP).
 */
const AP_MILESTONE_LEVELS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  12, 14, 16, 18, 20, 22, 24, 26, 28, 30,
  33, 36, 39, 42, 45, 48, 51, 54, 57, 60,
  63, 66, 69, 72, 75, 78, 81, 84, 87, 90,
  93, 96, 99, 102, 104,
];

export function getAbilityPointBudget(level: number): number {
  let ap = 0;
  for (const lv of AP_MILESTONE_LEVELS) {
    if (level >= lv) ap++;
    else break;
  }
  return ap;
}

/**
 * Returns the minimum combat level at which the player has at least `requiredAp` total AP.
 */
export function getMinLevelForAp(requiredAp: number): number {
  if (requiredAp <= 0) return 1;
  const idx = Math.min(AP_MILESTONE_LEVELS.length - 1, requiredAp - 1);
  return AP_MILESTONE_LEVELS[idx];
}

interface NodeContribution {
  spellMult: number;
  meleeMult: number;
  spellCostDelta: number; // negative = cheaper spell
  manaPerSec: number;
  ehpFactor: number; // additive fraction (e.g. +0.08 => *1.08 EHP)
  walkSpeed: number; // % walk speed
  elemWeights: Record<ElementType, number>;
  utilityScore: number;
}

const ELEM_INDEX: ElementType[] = ['earth', 'thunder', 'water', 'fire', 'air'];

/**
 * Extracts quantitative combat/defensive/utility contribution of an Ability Tree node
 * from its structured Wynnbuilder effects, properties, and description.
 */
export function analyzeNodeContribution(node: AbilityNode): NodeContribution {
  const c: NodeContribution = {
    spellMult: 0,
    meleeMult: 0,
    spellCostDelta: 0,
    manaPerSec: 0,
    ehpFactor: 0,
    walkSpeed: 0,
    elemWeights: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    utilityScore: 0,
  };

  for (const eff of node.effects || []) {
    if (eff.type === 'add_spell_prop') {
      if (typeof eff.cost === 'number') {
        // Wynncraft 2.0 mana is 5x old scale (e.g. -10 => -2 mana)
        c.spellCostDelta += eff.cost / 5;
      }
      if (Array.isArray(eff.multipliers)) {
        const sumPct = eff.multipliers.reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0);
        const isMelee = eff.base_spell === 0 || (eff.target_part || '').toLowerCase().includes('melee');
        if (isMelee) {
          c.meleeMult += sumPct / 100;
        } else {
          c.spellMult += sumPct / 100;
        }
        for (let i = 0; i < 5; i++) {
          const v = eff.multipliers[i + 1];
          if (typeof v === 'number' && v > 0) {
            c.elemWeights[ELEM_INDEX[i]] += v / 100;
          }
        }
      }
    } else if (eff.type === 'replace_spell') {
      // Major spell upgrade / new spell branch
      let bestPartPct = 0;
      for (const p of eff.parts || []) {
        if (Array.isArray(p.multipliers)) {
          const sum = p.multipliers.reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0);
          if (sum > bestPartPct) bestPartPct = sum;
          for (let i = 0; i < 5; i++) {
            const v = p.multipliers[i + 1];
            if (typeof v === 'number' && v > 0) {
              c.elemWeights[ELEM_INDEX[i]] += v / 200;
            }
          }
        }
      }
      // Replacing a spell generally improves DPS/rotation significantly
      c.spellMult += Math.min(0.85, Math.max(0.2, bestPartPct / 450));
      c.utilityScore += 0.35;
    } else if (eff.type === 'raw_stat' && Array.isArray(eff.bonuses)) {
      for (const b of eff.bonuses) {
        const val = typeof b.value === 'number' ? b.value : 0;
        const name = (b.name || '').toLowerCase();
        if (name.includes('sd') || name.includes('spell')) c.spellMult += val / 120;
        else if (name.includes('md') || name.includes('melee')) c.meleeMult += val / 120;
        else if (name.includes('mr') || name.includes('mana')) c.manaPerSec += val / 5;
        else if (name.includes('spd') || name.includes('walk')) c.walkSpeed += val;
        else if (name.includes('def') || name.includes('hp')) c.ehpFactor += val / 250;
      }
    }
  }

  // Structured properties
  const props = node.properties || {};
  const num = (k: string) => (typeof props[k] === 'number' ? (props[k] as number) : 0);

  if (num('damage_boost') > 0) {
    const db = num('damage_boost');
    const frac = db > 2 ? db / 100 : db;
    c.spellMult += frac * 0.6;
    c.meleeMult += frac * 0.4;
  }
  if (num('damage_reduction') > 0) {
    const dr = num('damage_reduction');
    c.ehpFactor += Math.min(0.25, dr > 1 ? dr / 100 : dr);
  }
  if (num('defense_bonus') > 0) {
    const db = num('defense_bonus');
    c.ehpFactor += Math.min(0.2, db > 1 ? db / 100 : db);
  }
  if (num('manaRegen') > 0) c.manaPerSec += num('manaRegen') / 5;
  if (num('mana_gain') > 0) c.manaPerSec += num('mana_gain') / 8;
  if (num('speed') > 0) c.walkSpeed += num('speed') > 2 ? num('speed') : num('speed') * 100;
  if (num('heretic_speed') > 0) c.walkSpeed += num('heretic_speed');
  if (num('attackSpeed') > 0) c.meleeMult += num('attackSpeed') * 0.15;
  if (num('num_puppets') > 0) c.spellMult += num('num_puppets') * 0.2;
  if (num('num_orbs') > 0) {
    c.spellMult += num('num_orbs') * 0.12;
    c.ehpFactor += 0.06;
  }
  if (num('clone') > 0) c.ehpFactor += 0.1;

  // Parse explicit numeric stats from official Wynncraft API v3 descriptions
  const rawDesc = node.desc || '';
  const desc = rawDesc.toLowerCase();

  // Mana Cost reduction (e.g. "Mana Cost: -10" -> -2 mana in 1..20 scale)
  const manaCostMatch = rawDesc.match(/Mana Cost:\s*([+-]\d+)/i);
  if (manaCostMatch) {
    c.spellCostDelta += Number(manaCostMatch[1]) / 5;
  }

  // Total Damage or +X% Damage
  const totalDmgMatch = rawDesc.match(/Total Damage:\s*\+?(\d+)%/i);
  if (totalDmgMatch && c.spellMult === 0) {
    const pct = Number(totalDmgMatch[1]);
    c.spellMult += Math.min(0.9, pct / 450);
  }
  const bonusDmgMatch = rawDesc.match(/\+(\d+)%\s*(?:Damage|Spell Damage|Total Damage)/i);
  if (bonusDmgMatch) {
    c.spellMult += Math.min(0.6, Number(bonusDmgMatch[1]) / 120);
  }

  // Elemental damage bonuses (e.g. "Water Damage: +15%")
  for (const el of ELEM_INDEX) {
    const elRegex = new RegExp(`${el}\\s+damage:\\s*\\+?(\\d+)%`, 'i');
    const m = rawDesc.match(elRegex);
    if (m) {
      const pct = Number(m[1]);
      c.elemWeights[el] += pct / 100;
      c.spellMult += pct / 180;
      c.meleeMult += pct / 220;
    }
  }

  // Walk Speed bonus (e.g. "+80% Walk Speed")
  const wsMatch = rawDesc.match(/\+(\d+)%\s*Walk Speed/i);
  if (wsMatch) {
    c.walkSpeed += Math.min(40, Number(wsMatch[1]) * 0.4);
  }

  // Lightweight keyword heuristics for mechanical nodes without explicit numeric effects
  if (c.spellMult === 0 && c.meleeMult === 0) {
    if (desc.includes('damage') || desc.includes('explosion') || desc.includes('meteor') || desc.includes('aura') || desc.includes('storm') || desc.includes('uppercut')) {
      c.spellMult += node.cost >= 2 ? 0.38 : 0.18;
    }
    if (desc.includes('main attack') || desc.includes('melee') || desc.includes('critical')) {
      c.meleeMult += node.cost >= 2 ? 0.35 : 0.16;
    }
  }
  if (c.manaPerSec === 0 && (desc.includes('mana') || desc.includes('cheaper'))) {
    c.manaPerSec += desc.includes('restore') || desc.includes('gain') ? 1.2 : 0.6;
  }
  if (c.ehpFactor === 0 && (desc.includes('heal') || desc.includes('resistance') || desc.includes('shield') || desc.includes('health'))) {
    c.ehpFactor += node.cost >= 2 ? 0.1 : 0.05;
  }
  if (c.walkSpeed === 0 && (desc.includes('speed') || desc.includes('mobility') || desc.includes('dash'))) {
    c.walkSpeed += 8;
  }

  // Deep keystone nodes (cost 2 or high archetypeReq or minLevel) carry strong mechanical synergy
  if (node.cost >= 2) c.utilityScore += 0.45;
  if ((node.archetypeReq ?? 0) >= 6) c.utilityScore += 0.3;
  if ((node.minLevel ?? 0) >= 70) c.utilityScore += 0.35;

  return c;
}

export function scoreNodeForConfig(
  node: AbilityNode,
  contrib: NodeContribution,
  config: OptimizationConfig,
  focusArchetype: string | null
): number {
  const w = config.weights;
  const wSum = Math.max(1, w.dps + w.ehp + w.sustain + w.xpBonus + w.walkSpeed);

  const dpsVal =
    config.playstyle === 'spell'
      ? contrib.spellMult * 1.4 + contrib.meleeMult * 0.2
      : config.playstyle === 'melee'
        ? contrib.meleeMult * 1.4 + contrib.spellMult * 0.2
        : (contrib.spellMult + contrib.meleeMult) * 0.85;

  const sustainVal = contrib.manaPerSec * 0.25 + Math.max(0, -contrib.spellCostDelta) * 0.3;
  const ehpVal = contrib.ehpFactor * 5.0;
  const wsVal = contrib.walkSpeed * 0.025;

  let score =
    (w.dps * dpsVal + w.ehp * ehpVal + w.sustain * sustainVal + w.walkSpeed * wsVal) / wSum +
    contrib.utilityScore * 0.35;

  if (focusArchetype && node.archetype === focusArchetype) {
    score += 0.22;
  }
  return score;
}

/**
 * Verifies all Wynncraft Ability Tree constraints:
 * - AP budget
 * - Root connectivity via `parents`
 * - `dependencies` satisfied
 * - `blockers` mutually exclusive
 * - `archetypeReq` satisfied
 */
export function validateAbilityTree(
  nodes: AbilityNode[],
  selectedIds: Set<number>,
  apBudget: number,
  maxLevel = 120
): { valid: boolean; apUsed: number } {
  const byId = new Map<number, AbilityNode>(nodes.map((n) => [n.id, n]));
  if (selectedIds.size === 0) return { valid: true, apUsed: 0 };

  let apUsed = 0;
  const archCounts: Record<string, number> = {};

  for (const id of selectedIds) {
    const n = byId.get(id);
    if (!n) return { valid: false, apUsed: 999 };
    if (n.minLevel && n.minLevel > maxLevel) return { valid: false, apUsed: 999 };
    apUsed += n.cost;
    if (n.archetype) archCounts[n.archetype] = (archCounts[n.archetype] || 0) + 1;
  }
  if (apUsed > apBudget) return { valid: false, apUsed };

  // Root check & BFS connectivity from root (nodes with parents.length === 0)
  const roots = nodes.filter((n) => n.parents.length === 0 && selectedIds.has(n.id));
  if (roots.length === 0) return { valid: false, apUsed };

  const childrenMap = new Map<number, number[]>();
  for (const n of nodes) {
    for (const p of n.parents) {
      const list = childrenMap.get(p) || [];
      list.push(n.id);
      childrenMap.set(p, list);
    }
  }

  const visited = new Set<number>(roots.map((r) => r.id));
  const queue = [...visited];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const ch of childrenMap.get(cur) || []) {
      if (selectedIds.has(ch) && !visited.has(ch)) {
        visited.add(ch);
        queue.push(ch);
      }
    }
  }
  if (visited.size !== selectedIds.size) return { valid: false, apUsed };

  // Check dependencies, blockers, and archetypeReq
  for (const id of selectedIds) {
    const n = byId.get(id)!;
    for (const dep of n.dependencies) {
      if (!selectedIds.has(dep)) return { valid: false, apUsed };
    }
    for (const blk of n.blockers) {
      if (selectedIds.has(blk)) return { valid: false, apUsed };
    }
    const reqArch = n.archetypeReqName || n.archetype;
    if (reqArch && n.archetypeReq && n.archetypeReq > 0) {
      const count = archCounts[reqArch] || 0;
      const selfBonus = n.archetype === reqArch ? 1 : 0;
      if (count - selfBonus < n.archetypeReq) return { valid: false, apUsed };
    }
  }

  return { valid: true, apUsed };
}

export function aggregateTreeModifiers(
  nodes: AbilityNode[],
  selectedIds: Set<number>
): AbilityTreeModifiers {
  const byId = new Map<number, AbilityNode>(nodes.map((n) => [n.id, n]));
  let spellMultBonus = 0;
  let meleeMultBonus = 0;
  let spellCostDelta = 0;
  let manaPerSecBonus = 0;
  let ehpAdd = 0;
  let walkSpeedBonus = 0;
  const elemTotals: Record<ElementType, number> = {
    earth: 0,
    thunder: 0,
    water: 0,
    fire: 0,
    air: 0,
  };

  for (const id of selectedIds) {
    const n = byId.get(id);
    if (!n) continue;
    const c = analyzeNodeContribution(n);
    spellMultBonus += c.spellMult;
    meleeMultBonus += c.meleeMult;
    spellCostDelta += c.spellCostDelta;
    manaPerSecBonus += c.manaPerSec;
    ehpAdd += c.ehpFactor;
    walkSpeedBonus += c.walkSpeed;
    for (const el of ELEM_INDEX) elemTotals[el] += c.elemWeights[el];
  }

  // Normalize elemental conversions softly (capped at 0.5 total extra conversion)
  const elemConversions: Partial<Record<ElementType, number>> = {};
  const elemSum = ELEM_INDEX.reduce((s, el) => s + elemTotals[el], 0);
  if (elemSum > 0) {
    const scale = Math.min(0.5, elemSum * 0.15) / elemSum;
    for (const el of ELEM_INDEX) {
      if (elemTotals[el] > 0) {
        elemConversions[el] = Number((elemTotals[el] * scale).toFixed(3));
      }
    }
  }

  return {
    // Cap realistic total multiplier boosts so gear + tree scaling stays balanced
    spellMultBonus: Math.min(3.5, spellMultBonus * 0.55),
    meleeMultBonus: Math.min(1.5, meleeMultBonus * 0.55),
    spellCostDelta: Math.max(-5, Math.min(4, spellCostDelta)),
    manaPerSecBonus: Math.min(10, manaPerSecBonus),
    ehpMultFactor: Math.min(1.65, 1 + ehpAdd * 0.65),
    walkSpeedBonus: Math.min(60, Math.round(walkSpeedBonus)),
    elemConversions,
  };
}

/**
 * Finds the minimum-AP valid chain of unpicked nodes needed to unlock `targetId`
 * from the currently selected set, respecting parents, dependencies, and blockers.
 */
function findShortestUnlockPath(
  targetId: number,
  byId: Map<number, AbilityNode>,
  selected: Set<number>,
  blockedBySelected: Set<number>,
  maxCost: number
): number[] | null {
  if (selected.has(targetId) || blockedBySelected.has(targetId)) return null;

  const target = byId.get(targetId);
  if (!target) return null;

  // Backward Dijkstra/BFS from target to any node in `selected`
  // State: nodeId -> { cost, pathFromSelected }
  const memo = new Map<number, number[] | null>();
  const visiting = new Set<number>();

  const resolve = (id: number, budgetLeft: number): number[] | null => {
    if (selected.has(id)) return [];
    if (blockedBySelected.has(id) || visiting.has(id)) return null;
    const node = byId.get(id);
    if (!node || node.cost > budgetLeft) return null;
    if (memo.has(id)) return memo.get(id)!;

    visiting.add(id);

    // Choose cheapest parent path (if node has parents)
    let bestParentChain: number[] | null = null;
    if (node.parents.length === 0) {
      bestParentChain = [];
    } else {
      let bestCost = Infinity;
      for (const p of node.parents) {
        const chain = resolve(p, budgetLeft - node.cost);
        if (chain !== null) {
          const c = chain.reduce((s, nid) => s + (byId.get(nid)?.cost ?? 1), 0);
          if (c < bestCost) {
            bestCost = c;
            bestParentChain = chain;
          }
        }
      }
    }

    if (bestParentChain === null) {
      visiting.delete(id);
      memo.set(id, null);
      return null;
    }

    const combined = new Set<number>(bestParentChain);
    // Also satisfy explicit dependencies
    for (const dep of node.dependencies) {
      if (!selected.has(dep) && !combined.has(dep)) {
        const depChain = resolve(dep, budgetLeft - node.cost);
        if (depChain === null) {
          visiting.delete(id);
          memo.set(id, null);
          return null;
        }
        for (const d of depChain) combined.add(d);
      }
    }
    combined.add(id);

    // Verify no internal blocker conflicts and total cost fits
    let totalCost = 0;
    for (const nid of combined) {
      const n = byId.get(nid)!;
      totalCost += n.cost;
      if (blockedBySelected.has(nid)) {
        visiting.delete(id);
        memo.set(id, null);
        return null;
      }
      for (const blk of n.blockers) {
        if (combined.has(blk) || selected.has(blk)) {
          visiting.delete(id);
          memo.set(id, null);
          return null;
        }
      }
    }

    visiting.delete(id);
    if (totalCost > budgetLeft) {
      memo.set(id, null);
      return null;
    }

    const result = Array.from(combined);
    memo.set(id, result);
    return result;
  };

  return resolve(targetId, maxCost);
}

function buildGreedySteinerTree(
  nodes: AbilityNode[],
  byId: Map<number, AbilityNode>,
  nodeScores: Map<number, number>,
  apBudget: number,
  maxLevel: number
): Set<number> {
  const selected = new Set<number>();
  const root = nodes.find((n) => n.parents.length === 0);
  if (!root || root.cost > apBudget) return selected;

  selected.add(root.id);
  let apUsed = root.cost;

  while (apUsed < apBudget) {
    const remaining = apBudget - apUsed;
    const blocked = new Set<number>();
    const archCounts: Record<string, number> = {};

    for (const id of selected) {
      const n = byId.get(id)!;
      for (const b of n.blockers) blocked.add(b);
      if (n.archetype) archCounts[n.archetype] = (archCounts[n.archetype] || 0) + 1;
    }
    // Also mark any node that blocks an already selected node or exceeds combat level
    for (const n of nodes) {
      if (n.blockers.some((b) => selected.has(b))) blocked.add(n.id);
      if (n.minLevel && n.minLevel > maxLevel) blocked.add(n.id);
    }

    let bestChain: number[] | null = null;
    let bestEfficiency = -Infinity;

    for (const cand of nodes) {
      if (selected.has(cand.id) || blocked.has(cand.id)) continue;
      if (cand.cost > remaining) continue;

      const chain = findShortestUnlockPath(cand.id, byId, selected, blocked, remaining);
      if (!chain || chain.length === 0) continue;

      // Verify chain can be unlocked sequentially respecting parents, dependencies, minLevel, and archetypeReq
      const simUnlocked = new Set<number>(selected);
      const simArchCounts = { ...archCounts };
      const simPending = new Set<number>(chain);
      let chainSeqOk = true;

      while (simPending.size > 0) {
        let progressed = false;
        for (const nid of Array.from(simPending)) {
          const n = byId.get(nid)!;
          const lvlOk = !n.minLevel || n.minLevel <= maxLevel;
          const pOk = n.parents.length === 0 || n.parents.some((p) => simUnlocked.has(p));
          const dOk = n.dependencies.every((d) => simUnlocked.has(d));
          const reqArch = n.archetypeReqName || n.archetype;
          const aOk =
            !reqArch ||
            !n.archetypeReq ||
            n.archetypeReq <= 0 ||
            (simArchCounts[reqArch] || 0) >= n.archetypeReq;
          if (lvlOk && pOk && dOk && aOk) {
            simUnlocked.add(nid);
            if (n.archetype) simArchCounts[n.archetype] = (simArchCounts[n.archetype] || 0) + 1;
            simPending.delete(nid);
            progressed = true;
          }
        }
        if (!progressed) {
          chainSeqOk = false;
          break;
        }
      }
      if (!chainSeqOk) continue;

      let chainCost = 0;
      let chainScore = 0;
      for (const nid of chain) {
        chainCost += byId.get(nid)!.cost;
        chainScore += nodeScores.get(nid) ?? 0;
      }

      // Slight preference for longer high-value chains that unlock keystones
      const efficiency = chainScore / Math.max(1, chainCost);
      if (efficiency > bestEfficiency) {
        bestEfficiency = efficiency;
        bestChain = chain;
      }
    }

    if (!bestChain) break;

    for (const nid of bestChain) {
      if (!selected.has(nid)) {
        selected.add(nid);
        apUsed += byId.get(nid)!.cost;
      }
    }
  }

  return selected;
}

/**
 * Computes an exact monotonic level-by-level unlock order (Lv. 1 -> target level)
 * for all nodes in `selectedIds`, respecting parents, dependencies, archetypeReq,
 * and AP gained at each milestone level (including saving 1 AP when a 2-AP node is next).
 */
function buildLevelByLevelOrder(
  byId: Map<number, AbilityNode>,
  selectedIds: Set<number>,
  nodeScores: Map<number, number>
): AbilityUnlockStep[] {
  const unlocked = new Set<number>();
  const archCounts: Record<string, number> = {};
  const steps: AbilityUnlockStep[] = [];
  let apSpent = 0;

  // Precompute subtree size/value inside selectedIds so connector nodes leading to big keystones are prioritized
  const childrenInSelected = new Map<number, number[]>();
  for (const id of selectedIds) {
    const n = byId.get(id);
    if (!n) continue;
    for (const p of n.parents) {
      if (selectedIds.has(p)) {
        const list = childrenInSelected.get(p) || [];
        list.push(id);
        childrenInSelected.set(p, list);
      }
    }
  }

  const remaining = new Set<number>(selectedIds);

  while (remaining.size > 0) {
    // Find all nodes in `remaining` whose parents, dependencies, and archetypeReq are currently satisfied
    const ready: AbilityNode[] = [];
    for (const id of remaining) {
      const n = byId.get(id)!;
      const parentOk =
        n.parents.length === 0 || n.parents.some((p) => unlocked.has(p));
      if (!parentOk) continue;

      const depsOk = n.dependencies.every((d) => unlocked.has(d));
      if (!depsOk) continue;

      const reqArch = n.archetypeReqName || n.archetype;
      if (reqArch && n.archetypeReq && n.archetypeReq > 0) {
        if ((archCounts[reqArch] || 0) < n.archetypeReq) continue;
      }
      ready.push(n);
    }

    if (ready.length === 0) break;

    // Prioritize by earliest minLevel requirement first, then highest score/AP + lookahead bonus
    ready.sort((a, b) => {
      const aMin = a.minLevel ?? 1;
      const bMin = b.minLevel ?? 1;
      const curApLevel = getMinLevelForAp(apSpent + 1);
      const aLocked = aMin > curApLevel ? 1 : 0;
      const bLocked = bMin > curApLevel ? 1 : 0;
      if (aLocked !== bLocked) return aLocked - bLocked;

      const aChildBonus = (childrenInSelected.get(a.id)?.length ?? 0) * 0.15;
      const bChildBonus = (childrenInSelected.get(b.id)?.length ?? 0) * 0.15;
      const aVal = ((nodeScores.get(a.id) ?? 0) + aChildBonus) / Math.max(1, a.cost);
      const bVal = ((nodeScores.get(b.id) ?? 0) + bChildBonus) / Math.max(1, b.cost);
      return bVal - aVal || a.row - b.row || a.id - b.id;
    });

    const chosen = ready[0];
    const prevApSpent = apSpent;
    const prevLevel = steps.length > 0 ? steps[steps.length - 1].unlockLevel : 1;
    apSpent += chosen.cost;
    const unlockLevel = Math.max(prevLevel, getMinLevelForAp(apSpent), chosen.minLevel ?? 1);
    const apBudgetAtLevel = getAbilityPointBudget(unlockLevel);

    unlocked.add(chosen.id);
    remaining.delete(chosen.id);
    if (chosen.archetype) {
      archCounts[chosen.archetype] = (archCounts[chosen.archetype] || 0) + 1;
    }

    steps.push({
      step: steps.length + 1,
      unlockLevel,
      apBudgetAtLevel,
      apSpentAfter: apSpent,
      nodeId: chosen.id,
      nodeName: chosen.name,
      cost: chosen.cost,
      archetype: chosen.archetype,
      savedApFromPrev: chosen.cost > 1 && prevApSpent > 0,
    });
  }

  return steps;
}

/**
 * Optimizes the Wynncraft Ability Tree for the given class, combat level, and multi-objective weights.
 * Evaluates Steiner-lookahead trees across all 3 class archetypes + hybrid, returning the mathematically
 * highest-scoring valid connected subgraph within the level's AP budget plus exact level-by-level unlock order.
 */
export function optimizeAbilityTree(
  nodes: AbilityNode[] | undefined,
  config: OptimizationConfig
): AbilityTreeSolution | null {
  if (!nodes || nodes.length === 0) return null;

  const apBudget = getAbilityPointBudget(config.level);
  const byId = new Map<number, AbilityNode>(nodes.map((n) => [n.id, n]));
  const contribs = new Map<number, NodeContribution>(
    nodes.map((n) => [n.id, analyzeNodeContribution(n)])
  );

  const archetypes = Array.from(
    new Set(nodes.map((n) => n.archetype).filter((a): a is string => Boolean(a)))
  );

  const focusList: Array<string | null> =
    config.abilityTreeFocusArchetype && config.abilityTreeFocusArchetype !== 'auto'
      ? [config.abilityTreeFocusArchetype]
      : [null, ...archetypes];

  let bestSet: Set<number> = new Set();
  let bestScore = -Infinity;

  for (const focus of focusList) {
    const nodeScores = new Map<number, number>();
    for (const n of nodes) {
      nodeScores.set(n.id, scoreNodeForConfig(n, contribs.get(n.id)!, config, focus));
    }
    const candidate = buildGreedySteinerTree(nodes, byId, nodeScores, apBudget, config.level);
    const check = validateAbilityTree(nodes, candidate, apBudget, config.level);
    if (!check.valid) continue;

    // Score candidate using neutral (non-biased) node values so archetypes compete fairly
    let totalScore = 0;
    for (const id of candidate) {
      totalScore += scoreNodeForConfig(byId.get(id)!, contribs.get(id)!, config, null);
    }

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestSet = candidate;
    }
  }

  const check = validateAbilityTree(nodes, bestSet, apBudget, config.level);
  const archetypeCounts: Record<string, number> = {};
  for (const id of bestSet) {
    const a = byId.get(id)?.archetype;
    if (a) archetypeCounts[a] = (archetypeCounts[a] || 0) + 1;
  }

  let dominantArchetype = archetypes[0] || 'Geral';
  let maxCount = -1;
  for (const [arch, cnt] of Object.entries(archetypeCounts)) {
    if (cnt > maxCount) {
      maxCount = cnt;
      dominantArchetype = arch;
    }
  }

  const neutralScores = new Map<number, number>();
  for (const n of nodes) {
    neutralScores.set(n.id, scoreNodeForConfig(n, contribs.get(n.id)!, config, null));
  }
  const unlockOrder = buildLevelByLevelOrder(byId, bestSet, neutralScores);
  const modifiers = aggregateTreeModifiers(nodes, bestSet);

  return {
    wynnClass: config.wynnClass,
    level: config.level,
    apBudget,
    apUsed: check.apUsed,
    selectedNodeIds: Array.from(bestSet).sort((a, b) => a - b),
    unlockOrder,
    dominantArchetype,
    archetypeCounts,
    modifiers,
    score: Number(bestScore.toFixed(3)),
    valid: check.valid,
  };
}
