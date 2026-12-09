import {
  EQUIP_SLOTS,
  getSkillPointBudget,
  SKILL_RAW_ID_KEYS,
} from './constants';
import type {
  ActiveSetInfo,
  EquipSlot,
  IdRange,
  RollMode,
  SetDef,
  SkillPointSolution,
  SkillTuple,
  WynnItem,
} from './types';

export function resolveIdValue(val: IdRange | undefined, rollMode: RollMode): number {
  if (val === undefined) return 0;
  if (typeof val === 'number') return val;
  // In Wynncraft API v3, [min, raw, max] always has max = best roll and raw = base/average roll
  return rollMode === 'max' ? val[2] : val[1];
}

export function getItemBonusSp(item: WynnItem, rollMode: RollMode): SkillTuple {
  return [
    resolveIdValue(item.ids[SKILL_RAW_ID_KEYS[0]], rollMode),
    resolveIdValue(item.ids[SKILL_RAW_ID_KEYS[1]], rollMode),
    resolveIdValue(item.ids[SKILL_RAW_ID_KEYS[2]], rollMode),
    resolveIdValue(item.ids[SKILL_RAW_ID_KEYS[3]], rollMode),
    resolveIdValue(item.ids[SKILL_RAW_ID_KEYS[4]], rollMode),
  ];
}

export function computeActiveSets(
  items: WynnItem[],
  setsDb: Record<string, SetDef>
): { activeSets: ActiveSetInfo[]; illegal: boolean } {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (!item.sets) continue;
    for (const setName of item.sets) {
      counts.set(setName, (counts.get(setName) || 0) + 1);
    }
  }

  const activeSets: ActiveSetInfo[] = [];
  let illegal = false;

  for (const [name, count] of counts.entries()) {
    const def = setsDb[name];
    if (!def || !def.bonuses || count <= 0) continue;
    const idx = Math.min(count, def.bonuses.length) - 1;
    const bonus = def.bonuses[idx] || {};
    if (bonus.illegal) illegal = true;
    if (Object.keys(bonus).length > 0) {
      activeSets.push({ name, count, bonuses: bonus });
    }
  }

  return { activeSets, illegal };
}

function getSetBonusSp(activeSets: ActiveSetInfo[]): SkillTuple {
  const sp: SkillTuple = [0, 0, 0, 0, 0];
  for (const s of activeSets) {
    for (let i = 0; i < 5; i++) {
      sp[i] += s.bonuses[SKILL_RAW_ID_KEYS[i]] || 0;
    }
  }
  return sp;
}

/**
 * Solves minimum assignable Skill Points and valid equip order for 8 armour/accessory pieces + 1 weapon.
 * Implements Wynncraft's equip-order bootstrapping:
 * - Items with 0 reqs (and positive SP bonuses) are equipped first.
 * - Armour/accessories are equipped before the weapon (weapon SP bonuses do not help equip armour).
 * - Whenever no remaining armour/accessory can be equipped with current SP, we choose the item
 *   requiring the least additional assigned SP (prioritizing items that give positive SP back).
 */
export function solveSkillPoints(
  slots: Record<EquipSlot, WynnItem>,
  level: number,
  rollMode: RollMode,
  setsDb: Record<string, SetDef>
): SkillPointSolution {
  const budget = getSkillPointBudget(level);
  const assigned: SkillTuple = [0, 0, 0, 0, 0];
  const equippedSlots: EquipSlot[] = [];
  const equippedItems: WynnItem[] = [];
  const remaining: EquipSlot[] = EQUIP_SLOTS.filter((s) => s !== 'weapon');

  const bonusFromItems: SkillTuple = [0, 0, 0, 0, 0];
  let currentSetSp: SkillTuple = [0, 0, 0, 0, 0];

  const getCurrentSp = (): SkillTuple => [
    assigned[0] + bonusFromItems[0] + currentSetSp[0],
    assigned[1] + bonusFromItems[1] + currentSetSp[1],
    assigned[2] + bonusFromItems[2] + currentSetSp[2],
    assigned[3] + bonusFromItems[3] + currentSetSp[3],
    assigned[4] + bonusFromItems[4] + currentSetSp[4],
  ];

  // Iteratively equip all 8 armour/accessory pieces
  while (remaining.length > 0) {
    const curSp = getCurrentSp();

    // Pick best next item: lowest additional SP needed; tie-break by highest positive SP granted
    let bestIdx = 0;
    let bestNeed = Infinity;
    let bestGain = -Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const slot = remaining[i];
      const item = slots[slot];
      const reqs = item.reqs;
      let need = 0;
      if (reqs) {
        for (let k = 0; k < 5; k++) {
          if (reqs[k] > 0 && curSp[k] < reqs[k]) {
            need += reqs[k] - curSp[k];
          }
        }
      }
      const b = getItemBonusSp(item, rollMode);
      const gain =
        Math.max(0, b[0]) +
        Math.max(0, b[1]) +
        Math.max(0, b[2]) +
        Math.max(0, b[3]) +
        Math.max(0, b[4]);

      if (need < bestNeed || (need === bestNeed && gain > bestGain)) {
        bestNeed = need;
        bestGain = gain;
        bestIdx = i;
      }
    }

    const chosenSlot = remaining.splice(bestIdx, 1)[0];
    const chosenItem = slots[chosenSlot];

    // Assign minimum required SP to wear this piece
    if (chosenItem.reqs) {
      for (let k = 0; k < 5; k++) {
        const req = chosenItem.reqs[k];
        if (req > 0 && curSp[k] < req) {
          assigned[k] += req - curSp[k];
        }
      }
    }

    equippedSlots.push(chosenSlot);
    equippedItems.push(chosenItem);

    const b = getItemBonusSp(chosenItem, rollMode);
    for (let k = 0; k < 5; k++) {
      bonusFromItems[k] += b[k];
    }

    // Recompute active set SP after equipping this piece
    const { activeSets } = computeActiveSets(equippedItems, setsDb);
    currentSetSp = getSetBonusSp(activeSets);
  }

  // Finally equip weapon (uses armour + accessory + set SP, weapon's own bonus doesn't satisfy its own req)
  const weapon = slots.weapon;
  const spBeforeWeapon = getCurrentSp();
  if (weapon.reqs) {
    for (let k = 0; k < 5; k++) {
      const req = weapon.reqs[k];
      if (req > 0 && spBeforeWeapon[k] < req) {
        assigned[k] += req - spBeforeWeapon[k];
      }
    }
  }
  equippedSlots.push('weapon');
  equippedItems.push(weapon);

  const wBonus = getItemBonusSp(weapon, rollMode);
  for (let k = 0; k < 5; k++) {
    bonusFromItems[k] += wBonus[k];
  }
  const { activeSets: finalSets } = computeActiveSets(equippedItems, setsDb);
  currentSetSp = getSetBonusSp(finalSets);

  // Check if any stat exceeded 100 assigned SP (Wynncraft hard cap per skill) or total exceeded budget
  let deficit = 0;
  let totalAssigned = 0;
  for (let k = 0; k < 5; k++) {
    totalAssigned += assigned[k];
    if (assigned[k] > 100) {
      deficit += assigned[k] - 100;
    }
  }
  if (totalAssigned > budget) {
    deficit += totalAssigned - budget;
  }

  const finalBonus: SkillTuple = [
    bonusFromItems[0] + currentSetSp[0],
    bonusFromItems[1] + currentSetSp[1],
    bonusFromItems[2] + currentSetSp[2],
    bonusFromItems[3] + currentSetSp[3],
    bonusFromItems[4] + currentSetSp[4],
  ];

  const total: SkillTuple = [
    assigned[0] + finalBonus[0],
    assigned[1] + finalBonus[1],
    assigned[2] + finalBonus[2],
    assigned[3] + finalBonus[3],
    assigned[4] + finalBonus[4],
  ];

  return {
    feasible: deficit === 0,
    budget,
    assigned,
    bonus: finalBonus,
    total,
    totalAssigned,
    equipOrder: equippedSlots,
    deficit,
  };
}
