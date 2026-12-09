import {
  ARCHETYPE_PRESETS,
  ARMOUR_SLOTS,
  ATTACK_SPEED_MULT,
  ATTACK_SPEED_ORDER,
  CLASS_INFO,
  ELEMENTS,
  EQUIP_SLOTS,
  getBasePlayerHp,
  POWDER_DATA,
  skillPointsToPct,
} from './constants';
import { computeActiveSets, resolveIdValue, solveSkillPoints } from './skillPoints';
import type {
  AbilityTreeModifiers,
  ArchetypePreset,
  AttackSpeed,
  BuildMetrics,
  ElementType,
  EquipSlot,
  EvaluatedBuild,
  OptimizationConfig,
  PowderAssignment,
  SetDef,
  SkillPointSolution,
  SkillTuple,
  WynnItem,
} from './types';

interface AggregatedIds {
  hpBase: number;
  rawHealth: number;
  spellDamage: number;
  rawSpellDamage: number;
  mainAttackDamage: number;
  rawMainAttackDamage: number;
  damage: number;
  rawDamage: number;
  elementalDamage: number;
  rawElementalDamage: number;
  elementalSpellDamage: number;
  rawElementalSpellDamage: number;
  elementalMainAttackDamage: number;
  rawElementalMainAttackDamage: number;
  neutralDamage: number;
  rawNeutralDamage: number;
  neutralSpellDamage: number;
  rawNeutralSpellDamage: number;
  neutralMainAttackDamage: number;
  rawNeutralMainAttackDamage: number;
  elemDmg: Record<ElementType, number>;
  elemSpellDmg: Record<ElementType, number>;
  elemMainDmg: Record<ElementType, number>;
  rawElemDmg: Record<ElementType, number>;
  rawElemSpellDmg: Record<ElementType, number>;
  rawElemMainDmg: Record<ElementType, number>;
  rawAttackSpeed: number;
  manaRegen: number;
  manaSteal: number;
  lifeSteal: number;
  healthRegen: number;
  healthRegenRaw: number;
  healingEfficiency: number;
  combatExperience: number;
  walkSpeed: number;
  lootBonus: number;
  poison: number;
  spellCostPct: [number, number, number, number];
  spellCostRaw: [number, number, number, number];
}

function createEmptyAgg(): AggregatedIds {
  return {
    hpBase: 0,
    rawHealth: 0,
    spellDamage: 0,
    rawSpellDamage: 0,
    mainAttackDamage: 0,
    rawMainAttackDamage: 0,
    damage: 0,
    rawDamage: 0,
    elementalDamage: 0,
    rawElementalDamage: 0,
    elementalSpellDamage: 0,
    rawElementalSpellDamage: 0,
    elementalMainAttackDamage: 0,
    rawElementalMainAttackDamage: 0,
    neutralDamage: 0,
    rawNeutralDamage: 0,
    neutralSpellDamage: 0,
    rawNeutralSpellDamage: 0,
    neutralMainAttackDamage: 0,
    rawNeutralMainAttackDamage: 0,
    elemDmg: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    elemSpellDmg: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    elemMainDmg: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    rawElemDmg: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    rawElemSpellDmg: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    rawElemMainDmg: { earth: 0, thunder: 0, water: 0, fire: 0, air: 0 },
    rawAttackSpeed: 0,
    manaRegen: 0,
    manaSteal: 0,
    lifeSteal: 0,
    healthRegen: 0,
    healthRegenRaw: 0,
    healingEfficiency: 0,
    combatExperience: 0,
    walkSpeed: 0,
    lootBonus: 0,
    poison: 0,
    spellCostPct: [0, 0, 0, 0],
    spellCostRaw: [0, 0, 0, 0],
  };
}

function addIdMapToAgg(
  agg: AggregatedIds,
  ids: Record<string, number | [number, number, number]>,
  rollMode: 'max' | 'average'
) {
  const g = (k: string) => resolveIdValue(ids[k], rollMode);
  agg.rawHealth += g('rawHealth');
  agg.spellDamage += g('spellDamage');
  agg.rawSpellDamage += g('rawSpellDamage');
  agg.mainAttackDamage += g('mainAttackDamage');
  agg.rawMainAttackDamage += g('rawMainAttackDamage');
  agg.damage += g('damage');
  agg.rawDamage += g('rawDamage');
  agg.elementalDamage += g('elementalDamage');
  agg.rawElementalDamage += g('rawElementalDamage');
  agg.elementalSpellDamage += g('elementalSpellDamage');
  agg.rawElementalSpellDamage += g('rawElementalSpellDamage');
  agg.elementalMainAttackDamage += g('elementalMainAttackDamage');
  agg.rawElementalMainAttackDamage += g('rawElementalMainAttackDamage');
  agg.neutralDamage += g('neutralDamage');
  agg.rawNeutralDamage += g('rawNeutralDamage');
  agg.neutralSpellDamage += g('neutralSpellDamage');
  agg.rawNeutralSpellDamage += g('rawNeutralSpellDamage');
  agg.neutralMainAttackDamage += g('neutralMainAttackDamage');
  agg.rawNeutralMainAttackDamage += g('rawNeutralMainAttackDamage');

  agg.elemDmg.earth += g('earthDamage');
  agg.elemDmg.thunder += g('thunderDamage');
  agg.elemDmg.water += g('waterDamage');
  agg.elemDmg.fire += g('fireDamage');
  agg.elemDmg.air += g('airDamage');

  agg.elemSpellDmg.earth += g('earthSpellDamage');
  agg.elemSpellDmg.thunder += g('thunderSpellDamage');
  agg.elemSpellDmg.water += g('waterSpellDamage');
  agg.elemSpellDmg.fire += g('fireSpellDamage');
  agg.elemSpellDmg.air += g('airSpellDamage');

  agg.elemMainDmg.earth += g('earthMainAttackDamage');
  agg.elemMainDmg.thunder += g('thunderMainAttackDamage');
  agg.elemMainDmg.water += g('waterMainAttackDamage');
  agg.elemMainDmg.fire += g('fireMainAttackDamage');
  agg.elemMainDmg.air += g('airMainAttackDamage');

  agg.rawElemDmg.earth += g('rawEarthDamage');
  agg.rawElemDmg.thunder += g('rawThunderDamage');
  agg.rawElemDmg.water += g('rawWaterDamage');
  agg.rawElemDmg.fire += g('rawFireDamage');
  agg.rawElemDmg.air += g('rawAirDamage');

  agg.rawElemSpellDmg.earth += g('rawEarthSpellDamage');
  agg.rawElemSpellDmg.thunder += g('rawThunderSpellDamage');
  agg.rawElemSpellDmg.water += g('rawWaterSpellDamage');
  agg.rawElemSpellDmg.fire += g('rawFireSpellDamage');
  agg.rawElemSpellDmg.air += g('rawAirSpellDamage');

  agg.rawElemMainDmg.earth += g('rawEarthMainAttackDamage');
  agg.rawElemMainDmg.thunder += g('rawThunderMainAttackDamage');
  agg.rawElemMainDmg.water += g('rawWaterMainAttackDamage');
  agg.rawElemMainDmg.fire += g('rawFireMainAttackDamage');
  agg.rawElemMainDmg.air += g('rawAirMainAttackDamage');

  agg.rawAttackSpeed += g('rawAttackSpeed');
  agg.manaRegen += g('manaRegen');
  agg.manaSteal += g('manaSteal');
  agg.lifeSteal += g('lifeSteal');
  agg.healthRegen += g('healthRegen');
  agg.healthRegenRaw += g('healthRegenRaw');
  agg.healingEfficiency += g('healingEfficiency');
  agg.combatExperience += g('combatExperience');
  agg.walkSpeed += g('walkSpeed');
  agg.lootBonus += g('lootBonus');
  agg.poison += g('poison');

  agg.spellCostPct[0] += g('1stSpellCost');
  agg.spellCostPct[1] += g('2ndSpellCost');
  agg.spellCostPct[2] += g('3rdSpellCost');
  agg.spellCostPct[3] += g('4thSpellCost');
  agg.spellCostRaw[0] += g('raw1stSpellCost');
  agg.spellCostRaw[1] += g('raw2ndSpellCost');
  agg.spellCostRaw[2] += g('raw3rdSpellCost');
  agg.spellCostRaw[3] += g('raw4thSpellCost');
}

export function getArchetype(archetypeId: string, wynnClass: string): ArchetypePreset {
  const found = ARCHETYPE_PRESETS.find((a) => a.id === archetypeId);
  if (found) return found;
  return ARCHETYPE_PRESETS.find((a) => a.wynnClass === wynnClass) || ARCHETYPE_PRESETS[0];
}

function getEffectiveAttackSpeed(baseSpeed: AttackSpeed | undefined, rawAtkSpeed: number): AttackSpeed {
  const idx = ATTACK_SPEED_ORDER.indexOf(baseSpeed || 'normal');
  const clamped = Math.max(0, Math.min(ATTACK_SPEED_ORDER.length - 1, idx + Math.round(rawAtkSpeed)));
  return ATTACK_SPEED_ORDER[clamped];
}

/**
 * Chooses optimal weapon powders for the given weapon, aggregated IDs, and SP.
 * Tests all 5 single-element stacks (e.g. all T6 Water, all T6 Earth, etc.) which are optimal
 * for elemental % synergy and powder specials in Wynncraft.
 */
function pickOptimalWeaponPowders(
  weapon: WynnItem,
  agg: AggregatedIds,
  totalSp: SkillTuple,
  usePowders: boolean,
  maxTier: 4 | 5 | 6,
  archetype: ArchetypePreset,
  playstyle: 'spell' | 'melee' | 'hybrid',
  customSpellMult?: number,
  treeMods?: AbilityTreeModifiers
): PowderAssignment['weapon'] {
  if (!usePowders || !weapon.powderSlots || weapon.powderSlots <= 0) {
    return [];
  }

  let bestElem: ElementType = 'water';
  let bestDps = -1;

  for (const elem of ELEMENTS) {
    const candidate = Array.from({ length: weapon.powderSlots }, () => ({
      element: elem,
      tier: maxTier,
    }));
    const dmg = computeCombatMetrics(weapon, agg, totalSp, candidate, archetype, playstyle, customSpellMult, treeMods);
    if (dmg.dps > bestDps) {
      bestDps = dmg.dps;
      bestElem = elem;
    }
  }

  return Array.from({ length: weapon.powderSlots }, () => ({
    element: bestElem,
    tier: maxTier,
  }));
}

function pickArmourPowders(
  slots: Record<EquipSlot, WynnItem>,
  usePowders: boolean,
  maxTier: 4 | 5 | 6
): PowderAssignment['armour'] {
  if (!usePowders) return {};
  const armour: PowderAssignment['armour'] = {};
  // Fill armour powder slots with Fire/Air/Water balanced defence powders (Fire gives highest raw def)
  for (const slot of ARMOUR_SLOTS) {
    const item = slots[slot];
    if (item.powderSlots > 0) {
      armour[slot] = Array.from({ length: item.powderSlots }, () => ({
        element: 'fire' as ElementType,
        tier: maxTier,
      }));
    }
  }
  return armour;
}

function computeCombatMetrics(
  weapon: WynnItem,
  agg: AggregatedIds,
  totalSp: SkillTuple,
  weaponPowders: PowderAssignment['weapon'],
  archetype: ArchetypePreset,
  playstyle: 'spell' | 'melee' | 'hybrid',
  customSpellMult?: number,
  treeMods?: AbilityTreeModifiers
): {
  dps: number;
  spellDps: number;
  meleeDps: number;
  spellHit: number;
  meleeHit: number;
  effectiveAttackSpeed: AttackSpeed;
  attacksPerSec: number;
  spellCost: number;
} {
  const baseSpeed = weapon.attackSpeed || 'normal';
  const baseSpeedMult = ATTACK_SPEED_MULT[baseSpeed];
  const effSpeed = getEffectiveAttackSpeed(baseSpeed, agg.rawAttackSpeed);
  const effAttacksPerSec = ATTACK_SPEED_MULT[effSpeed];

  // Base weapon average damage per element
  const avg = (r?: [number, number]) => (r ? (r[0] + r[1]) * 0.5 : 0);
  let neutralAvg = avg(weapon.base?.nDmg);
  const elemAvg: Record<ElementType, number> = {
    earth: avg(weapon.base?.eDmg),
    thunder: avg(weapon.base?.tDmg),
    water: avg(weapon.base?.wDmg),
    fire: avg(weapon.base?.fDmg),
    air: avg(weapon.base?.aDmg),
  };

  // Apply weapon powders (conversion + flat base damage)
  if (weaponPowders.length > 0) {
    const convTotals: Record<ElementType, number> = {
      earth: 0,
      thunder: 0,
      water: 0,
      fire: 0,
      air: 0,
    };
    let totalConv = 0;
    for (const p of weaponPowders) {
      const ps = POWDER_DATA[p.element][p.tier];
      convTotals[p.element] += ps.conversion;
      totalConv += ps.conversion;
      elemAvg[p.element] += (ps.minDmg + ps.maxDmg) * 0.5;
    }
    if (neutralAvg > 0 && totalConv > 0) {
      const scale = totalConv > 1 ? 1 / totalConv : 1;
      const convertedNeutral = neutralAvg * Math.min(1, totalConv);
      for (const el of ELEMENTS) {
        if (convTotals[el] > 0) {
          elemAvg[el] += neutralAvg * convTotals[el] * scale;
        }
      }
      neutralAvg = Math.max(0, neutralAvg - convertedNeutral);
    }
  }

  // Skill Point damage multipliers
  const strPct = skillPointsToPct(totalSp[0]); // STR -> +all dmg & +earth dmg
  const dexPct = skillPointsToPct(totalSp[1]); // DEX -> crit chance (+100% dmg on crit) & +thunder dmg
  const intPct = skillPointsToPct(totalSp[2]); // INT -> spell cost reduction & +water dmg
  const defPct = skillPointsToPct(totalSp[3]); // DEF -> +fire dmg
  const agiPct = skillPointsToPct(totalSp[4]); // AGI -> +air dmg

  const spElemBonus: Record<ElementType, number> = {
    earth: strPct,
    thunder: dexPct,
    water: intPct,
    fire: defPct,
    air: agiPct,
  };

  // Expected STR + DEX crit multiplier: (1 + strPct + dexPct)
  const strDexMult = 1 + strPct + dexPct;

  // --- SPELL DAMAGE ---
  const baseSpellMult = customSpellMult ?? archetype.spellMult;
  const spellMult = treeMods ? Math.max(1.5, baseSpellMult * 0.65 + treeMods.spellMultBonus) : baseSpellMult;
  // Spell base damage scales with weapon's BASE attack speed multiplier (Wynncraft spell normalization)
  let sNeutral = neutralAvg;
  const sElem: Record<ElementType, number> = { ...elemAvg };
  // Apply spell elemental conversion from remaining neutral (archetype + ability tree)
  const mergedConv: Partial<Record<ElementType, number>> = { ...archetype.spellConversions };
  if (treeMods) {
    for (const el of ELEMENTS) {
      if (treeMods.elemConversions[el]) {
        mergedConv[el] = (mergedConv[el] || 0) + treeMods.elemConversions[el]!;
      }
    }
  }
  let spellConvSum = 0;
  for (const el of ELEMENTS) {
    spellConvSum += mergedConv[el] || 0;
  }
  if (sNeutral > 0 && spellConvSum > 0) {
    const scale = spellConvSum > 1 ? 1 / spellConvSum : 1;
    for (const el of ELEMENTS) {
      const c = (mergedConv[el] || 0) * scale;
      if (c > 0) sElem[el] += sNeutral * c;
    }
    sNeutral = Math.max(0, sNeutral * (1 - Math.min(1, spellConvSum)));
  }

  const baseSpellMod = (agg.spellDamage + agg.damage) / 100;
  const neutralSpellMod = Math.max(
    0,
    1 + baseSpellMod + (agg.neutralDamage + agg.neutralSpellDamage) / 100
  );

  let spellBaseTotal = sNeutral * baseSpeedMult * spellMult * strDexMult * neutralSpellMod;
  for (const el of ELEMENTS) {
    if (sElem[el] <= 0) continue;
    const elemMod = Math.max(
      0,
      1 +
        baseSpellMod +
        spElemBonus[el] +
        (agg.elementalDamage +
          agg.elementalSpellDamage +
          agg.elemDmg[el] +
          agg.elemSpellDmg[el]) /
          100
    );
    spellBaseTotal += sElem[el] * baseSpeedMult * spellMult * strDexMult * elemMod;
  }

  const totalRawSpell =
    agg.rawSpellDamage +
    agg.rawDamage +
    agg.rawElementalDamage +
    agg.rawElementalSpellDamage +
    agg.rawNeutralDamage +
    agg.rawNeutralSpellDamage +
    ELEMENTS.reduce((acc, el) => acc + agg.rawElemDmg[el] + agg.rawElemSpellDmg[el], 0);

  const spellHit = Math.max(0, spellBaseTotal + totalRawSpell * (spellMult / 2.5));

  // Spell cost calculation (minimum 1 mana)
  const slotIdx = archetype.primarySpellSlot - 1;
  const intCostFactor = 1 - intPct * 0.5; // INT reduces spell cost up to ~40.4%
  const pctCostFactor = 1 + agg.spellCostPct[slotIdx] / 100;
  const treeCostDelta = treeMods ? treeMods.spellCostDelta : 0;
  const spellCost = Math.max(
    1,
    Math.ceil(
      archetype.baseSpellCost * intCostFactor * pctCostFactor +
        agg.spellCostRaw[slotIdx] +
        treeCostDelta
    )
  );

  // --- MELEE DAMAGE ---
  const effectiveMeleeMult = treeMods
    ? Math.max(0.8, archetype.meleeMult * 0.75 + treeMods.meleeMultBonus)
    : archetype.meleeMult;
  const baseMeleeMod = (agg.mainAttackDamage + agg.damage) / 100;
  const neutralMeleeMod = Math.max(
    0,
    1 + baseMeleeMod + (agg.neutralDamage + agg.neutralMainAttackDamage) / 100
  );

  let meleeBaseTotal = neutralAvg * effectiveMeleeMult * strDexMult * neutralMeleeMod;
  for (const el of ELEMENTS) {
    if (elemAvg[el] <= 0) continue;
    const elemMod = Math.max(
      0,
      1 +
        baseMeleeMod +
        spElemBonus[el] +
        (agg.elementalDamage +
          agg.elementalMainAttackDamage +
          agg.elemDmg[el] +
          agg.elemMainDmg[el]) /
          100
    );
    meleeBaseTotal += elemAvg[el] * effectiveMeleeMult * strDexMult * elemMod;
  }

  const totalRawMelee =
    agg.rawMainAttackDamage +
    agg.rawDamage +
    agg.rawElementalDamage +
    agg.rawElementalMainAttackDamage +
    agg.rawNeutralDamage +
    agg.rawNeutralMainAttackDamage +
    ELEMENTS.reduce((acc, el) => acc + agg.rawElemDmg[el] + agg.rawElemMainDmg[el], 0);

  const meleeHit = Math.max(0, meleeBaseTotal + totalRawMelee);
  const meleeDps = meleeHit * effAttacksPerSec + Math.max(0, agg.poison / 3);
  const spellDps = spellHit * archetype.castsPerSecond;

  let dps: number;
  if (playstyle === 'spell') {
    dps = spellDps + meleeDps * 0.15;
  } else if (playstyle === 'melee') {
    dps = meleeDps + spellDps * 0.1;
  } else {
    dps = spellDps * 0.65 + meleeDps * 0.65;
  }

  return {
    dps,
    spellDps,
    meleeDps,
    spellHit,
    meleeHit,
    effectiveAttackSpeed: effSpeed,
    attacksPerSec: effAttacksPerSec,
    spellCost,
  };
}

function computeFullMetrics(
  slots: Record<EquipSlot, WynnItem>,
  agg: AggregatedIds,
  totalSp: SkillTuple,
  weaponPowders: PowderAssignment['weapon'],
  config: OptimizationConfig,
  archetype: ArchetypePreset,
  treeMods?: AbilityTreeModifiers
): BuildMetrics {
  const combat = computeCombatMetrics(
    slots.weapon,
    agg,
    totalSp,
    weaponPowders,
    archetype,
    config.playstyle,
    config.customSpellMult,
    treeMods
  );

  // HP & EHP
  const basePlayerHp = getBasePlayerHp(config.level);
  const hp = Math.max(5, basePlayerHp + agg.hpBase + agg.rawHealth);
  const defPct = skillPointsToPct(totalSp[3]);
  const agiPct = skillPointsToPct(totalSp[4]);

  const defReduction = Math.min(0.8, defPct * 0.867);
  const agiDodge = Math.min(0.85, agiPct * 0.951);
  const agiMitigation = agiDodge * 0.9; // Dodge reduces incoming hit by 90%
  const classDefMult = CLASS_INFO[config.wynnClass].baseDefMult;
  const incomingMult = Math.max(0.05, (1 - defReduction) * (1 - agiMitigation) * (2 - classDefMult));
  const ehpTreeMult = treeMods ? treeMods.ehpMultFactor : archetype.ehpMult;
  const ehp = (hp / incomingMult) * ehpTreeMult;

  // Sustain: Mana & HP
  // Base natural mana regen is 25/5s (5/s) in Wynncraft 2.0+
  const treeMana = treeMods ? treeMods.manaPerSecBonus : 0;
  const manaPerSec = 5 + agg.manaRegen / 5 + agg.manaSteal / 3 + treeMana;
  const manaBurnPerSec =
    config.playstyle === 'melee'
      ? combat.spellCost * 0.25
      : combat.spellCost * archetype.castsPerSecond;
  const netManaPerSec = manaPerSec - manaBurnPerSec;

  const hprFactor = Math.max(0, 1 + agg.healthRegen / 100);
  const hprEffective = (agg.healthRegenRaw * hprFactor) / 4; // HPR ticks every 4s
  const lifeStealPerSec = agg.lifeSteal / 3;
  const healBoost = Math.max(0.5, 1 + agg.healingEfficiency / 100);
  const hpSustainPerSec = Math.max(0, (hprEffective + lifeStealPerSec) * healBoost);

  // Composite sustain score (mana sustainability + HP recovery)
  const sustainScore = Math.max(0, netManaPerSec * 120 + hpSustainPerSec * 0.8 + 400);

  return {
    dps: combat.dps,
    spellDps: combat.spellDps,
    meleeDps: combat.meleeDps,
    spellHit: combat.spellHit,
    meleeHit: combat.meleeHit,
    effectiveAttackSpeed: combat.effectiveAttackSpeed,
    attacksPerSec: combat.attacksPerSec,
    hp,
    ehp,
    defReductionPct: defReduction * 100,
    agiDodgePct: agiDodge * 100,
    manaRegen: agg.manaRegen,
    manaSteal: agg.manaSteal,
    netManaPerSec,
    spellCost: combat.spellCost,
    lifeSteal: agg.lifeSteal,
    hprEffective,
    sustainScore,
    xpBonus: agg.combatExperience,
    walkSpeed: agg.walkSpeed + (treeMods ? treeMods.walkSpeedBonus : 0),
    lootBonus: agg.lootBonus,
  };
}

/**
 * Computes scalar optimization score from BuildMetrics + user weights & constraints.
 * Level-normalized scales ensure weights behave consistently from level 1 to 120.
 */
export function computeScalarScore(
  metrics: BuildMetrics,
  sp: SkillPointSolution,
  config: OptimizationConfig
): { score: number; constraintsMet: boolean } {
  const lvlScale = Math.pow(Math.max(1, config.level) / 100, 1.85);
  const dpsScale = Math.max(60, 18000 * lvlScale);
  const ehpScale = Math.max(150, 35000 * lvlScale);
  const sustainScale = 1200;
  const xpScale = 120;
  const wsScale = 80;

  const w = config.weights;
  const wSum = Math.max(1, w.dps + w.ehp + w.sustain + w.xpBonus + w.walkSpeed);

  const normDps = metrics.dps / dpsScale;
  const normEhp = metrics.ehp / ehpScale;
  const normSustain = metrics.sustainScore / sustainScale;
  const normXp = Math.max(-0.5, metrics.xpBonus / xpScale);
  const normWs = Math.max(-0.5, metrics.walkSpeed / wsScale);

  let score =
    (w.dps * normDps +
      w.ehp * normEhp +
      w.sustain * normSustain +
      w.xpBonus * normXp +
      w.walkSpeed * normWs) /
    wSum;

  // Hard / soft constraint checks
  let constraintsMet = sp.feasible;
  let penalty = 0;

  if (!sp.feasible) {
    penalty += 10 + sp.deficit * 0.25;
  }
  if (metrics.ehp < config.constraints.minEhp) {
    constraintsMet = false;
    const gap = (config.constraints.minEhp - metrics.ehp) / Math.max(1, config.constraints.minEhp);
    penalty += 3 + gap * 8;
  }
  if (metrics.netManaPerSec < config.constraints.minManaRegen) {
    constraintsMet = false;
    const gap = config.constraints.minManaRegen - metrics.netManaPerSec;
    penalty += 2 + gap * 0.4;
  }
  if (metrics.walkSpeed < config.constraints.minWalkSpeed) {
    constraintsMet = false;
    const gap = (config.constraints.minWalkSpeed - metrics.walkSpeed) / 100;
    penalty += 2 + gap * 4;
  }
  if (metrics.xpBonus < config.constraints.minXpBonus) {
    constraintsMet = false;
    const gap = (config.constraints.minXpBonus - metrics.xpBonus) / 100;
    penalty += 2 + gap * 4;
  }
  if (config.filters.allowNoMajorNegativeHp && metrics.hp < getBasePlayerHp(config.level) * 0.5) {
    constraintsMet = false;
    penalty += 5;
  }

  return { score: score - penalty, constraintsMet };
}

/**
 * Allocates remaining unassigned Skill Points greedily in small steps to maximize scalar score.
 */
function allocateLeftoverSp(
  slots: Record<EquipSlot, WynnItem>,
  agg: AggregatedIds,
  sp: SkillPointSolution,
  weaponPowders: PowderAssignment['weapon'],
  config: OptimizationConfig,
  archetype: ArchetypePreset,
  treeMods?: AbilityTreeModifiers
): SkillPointSolution {
  if (!sp.feasible) return sp;
  let remaining = sp.budget - sp.totalAssigned;
  if (remaining <= 0) return sp;

  const assigned: SkillTuple = [...sp.assigned];
  const total: SkillTuple = [...sp.total];

  const evalForTotal = (t: SkillTuple) => {
    const m = computeFullMetrics(slots, agg, t, weaponPowders, config, archetype, treeMods);
    return computeScalarScore(m, sp, config).score;
  };

  // Allocate in chunks of 10 then 1 for speed + precision
  while (remaining > 0) {
    const step = remaining >= 10 ? 10 : remaining;
    let bestStat = -1;
    let bestScore = -Infinity;

    for (let k = 0; k < 5; k++) {
      if (assigned[k] >= 100 || total[k] >= 150) continue;
      const add = Math.min(step, 100 - assigned[k], 150 - total[k]);
      if (add <= 0) continue;
      const nextTotal: SkillTuple = [...total];
      nextTotal[k] += add;
      const s = evalForTotal(nextTotal);
      if (s > bestScore) {
        bestScore = s;
        bestStat = k;
      }
    }

    if (bestStat === -1) break;
    const add = Math.min(step, 100 - assigned[bestStat], 150 - total[bestStat]);
    assigned[bestStat] += add;
    total[bestStat] += add;
    remaining -= add;
  }

  return {
    ...sp,
    assigned,
    total,
    totalAssigned: assigned[0] + assigned[1] + assigned[2] + assigned[3] + assigned[4],
  };
}

export function getCanonicalBuildId(slots: Record<EquipSlot, WynnItem>): string {
  const rings = [slots.ring1.id, slots.ring2.id].sort();
  return [
    slots.helmet.id,
    slots.chestplate.id,
    slots.leggings.id,
    slots.boots.id,
    rings[0],
    rings[1],
    slots.bracelet.id,
    slots.necklace.id,
    slots.weapon.id,
  ].join('|');
}

/**
 * Evaluates a complete 9-slot Wynncraft build with exact non-linear formulas,
 * Set Bonuses, Powders, and optimal Skill Point assignment.
 */
export function evaluateBuild(
  slots: Record<EquipSlot, WynnItem>,
  config: OptimizationConfig,
  setsDb: Record<string, SetDef>,
  fastMode = false,
  treeMods?: AbilityTreeModifiers
): EvaluatedBuild {
  const items = EQUIP_SLOTS.map((s) => slots[s]);
  const { activeSets, illegal } = computeActiveSets(items, setsDb);
  const archetype = getArchetype(config.archetypeId, config.wynnClass);

  // Aggregate base HP + all item & set IDs
  const agg = createEmptyAgg();
  for (const item of items) {
    if (item.base?.hp) agg.hpBase += item.base.hp;
    addIdMapToAgg(agg, item.ids, config.rollMode);
  }
  for (const s of activeSets) {
    addIdMapToAgg(agg, s.bonuses, config.rollMode);
  }

  // Solve minimum SP + equip order
  let sp = solveSkillPoints(slots, config.level, config.rollMode, setsDb);
  if (illegal) {
    sp = { ...sp, feasible: false, deficit: sp.deficit + 100 };
  }

  // Pick optimal weapon powders
  const weaponPowders = pickOptimalWeaponPowders(
    slots.weapon,
    agg,
    sp.total,
    config.filters.usePowders,
    config.filters.maxPowderTier,
    archetype,
    config.playstyle,
    config.customSpellMult,
    treeMods
  );

  // Allocate leftover SP (in fastMode use larger chunks via same helper, or full precision)
  if (!fastMode || sp.feasible) {
    sp = allocateLeftoverSp(slots, agg, sp, weaponPowders, config, archetype, treeMods);
  }

  // Re-check powders after SP allocation if not fastMode
  const finalWeaponPowders = fastMode
    ? weaponPowders
    : pickOptimalWeaponPowders(
        slots.weapon,
        agg,
        sp.total,
        config.filters.usePowders,
        config.filters.maxPowderTier,
        archetype,
        config.playstyle,
        config.customSpellMult,
        treeMods
      );

  const armourPowders = pickArmourPowders(
    slots,
    config.filters.usePowders,
    config.filters.maxPowderTier
  );

  const metrics = computeFullMetrics(slots, agg, sp.total, finalWeaponPowders, config, archetype, treeMods);
  const { score, constraintsMet } = computeScalarScore(metrics, sp, config);

  const id = getCanonicalBuildId(slots);

  return {
    id,
    slots,
    powders: {
      weapon: finalWeaponPowders,
      armour: armourPowders,
    },
    sp,
    activeSets,
    metrics,
    constraintsMet: constraintsMet && !illegal,
    score: illegal ? score - 50 : score,
    paretoRank: 0,
  };
}
