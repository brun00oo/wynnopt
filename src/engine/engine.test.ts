import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getAbilityPointBudget,
  optimizeAbilityTree,
  validateAbilityTree,
} from './abilityTree';
import { EQUIP_SLOTS, getSkillPointBudget, skillPointsToPct } from './constants';
import { runOptimization } from './optimizer';
import { solveSkillPoints } from './skillPoints';
import type { EquipSlot, OptimizationConfig, WynnClass, WynnDatabase, WynnItem } from './types';

const dbPath = path.resolve(process.cwd(), 'public', 'data', 'wynn-db.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as WynnDatabase;

function makeBaseConfig(overrides: Partial<OptimizationConfig> = {}): OptimizationConfig {
  return {
    wynnClass: 'mage',
    level: 105,
    archetypeId: 'mage-riftwalker',
    playstyle: 'spell',
    rollMode: 'max',
    weights: { dps: 85, ehp: 55, sustain: 45, xpBonus: 0, walkSpeed: 15 },
    constraints: { minEhp: 15000, minManaRegen: 0, minWalkSpeed: -50, minXpBonus: 0 },
    filters: {
      allowMythic: false,
      allowFabled: true,
      allowUntradable: true,
      allowQuest: true,
      allowDungeon: true,
      usePowders: true,
      maxPowderTier: 6,
      allowNoMajorNegativeHp: true,
    },
    lockedItems: {},
    beamWidth: 28,
    generations: 16,
    ...overrides,
  };
}

describe('Wynncraft mathematical engine', () => {
  it('computes exact Wynncraft SP curve and level budgets', () => {
    expect(skillPointsToPct(0)).toBe(0);
    expect(skillPointsToPct(50)).toBeCloseTo(0.3985, 3);
    expect(skillPointsToPct(100)).toBeCloseTo(0.6496, 3);
    expect(skillPointsToPct(150)).toBeCloseTo(0.8078, 3);
    expect(skillPointsToPct(200)).toBe(skillPointsToPct(150));

    expect(getSkillPointBudget(1)).toBe(0);
    expect(getSkillPointBudget(50)).toBe(98);
    expect(getSkillPointBudget(100)).toBe(198);
    expect(getSkillPointBudget(101)).toBe(200);
    expect(getSkillPointBudget(120)).toBe(200);
  });

  it('bootstraps Skill Points via equip order', () => {
    const dummy = (id: string, slot: WynnItem['slot'], reqs?: [number, number, number, number, number], ids = {}): WynnItem => ({
      id,
      name: id,
      type: slot === 'weapon' ? 'weapon' : ['helmet', 'chestplate', 'leggings', 'boots'].includes(slot) ? 'armour' : 'accessory',
      slot,
      subType: slot === 'weapon' ? 'wand' : slot,
      tier: 'rare',
      level: 50,
      restriction: 'none',
      dropRestriction: 'normal',
      powderSlots: 0,
      ...(reqs ? { reqs } : {}),
      ids,
    });

    const slots: Record<EquipSlot, WynnItem> = {
      helmet: dummy('HelmNeedStr', 'helmet', [25, 0, 0, 0, 0]),
      chestplate: dummy('ChestGiveStr', 'chestplate', undefined, { rawStrength: 25 }),
      leggings: dummy('Legs', 'leggings'),
      boots: dummy('Boots', 'boots'),
      ring1: dummy('R1', 'ring'),
      ring2: dummy('R2', 'ring'),
      bracelet: dummy('Brac', 'bracelet'),
      necklace: dummy('Neck', 'necklace'),
      weapon: dummy('Wand', 'weapon', [25, 0, 0, 0, 0]),
    };

    const sol = solveSkillPoints(slots, 50, 'max', {});
    expect(sol.feasible).toBe(true);
    // ChestGiveStr should be equipped BEFORE HelmNeedStr, requiring 0 assigned STR!
    expect(sol.assigned[0]).toBe(0);
    expect(sol.equipOrder.indexOf('chestplate')).toBeLessThan(sol.equipOrder.indexOf('helmet'));
    expect(sol.equipOrder[sol.equipOrder.length - 1]).toBe('weapon');
  });

  it('optimizes a valid Lv.105 Mage build respecting Mythic filter and level caps', () => {
    const cfg = makeBaseConfig({ level: 105, wynnClass: 'mage' });
    const res = runOptimization(db, cfg);

    expect(res.bestBuild).not.toBeNull();
    const best = res.bestBuild!;
    expect(best.sp.feasible).toBe(true);
    expect(best.sp.totalAssigned).toBeLessThanOrEqual(200);
    expect(best.metrics.dps).toBeGreaterThan(5000);
    expect(best.metrics.ehp).toBeGreaterThan(15000);
    expect(res.paretoFront.length).toBeGreaterThan(0);

    for (const slot of EQUIP_SLOTS) {
      const it = best.slots[slot];
      expect(it.level).toBeLessThanOrEqual(105);
      expect(it.tier).not.toBe('mythic');
    }
    expect(best.slots.weapon.subType).toBe('wand');
  });

  it('optimizes a mid-level (Lv.45) Warrior leveling build with XP focus', () => {
    const cfg = makeBaseConfig({
      level: 45,
      wynnClass: 'warrior',
      archetypeId: 'warrior-paladin',
      playstyle: 'melee',
      weights: { dps: 60, ehp: 40, sustain: 30, xpBonus: 100, walkSpeed: 40 },
      constraints: { minEhp: 2000, minManaRegen: -5, minWalkSpeed: -20, minXpBonus: 0 },
    });
    const res = runOptimization(db, cfg);

    expect(res.bestBuild).not.toBeNull();
    const best = res.bestBuild!;
    expect(best.sp.feasible).toBe(true);
    expect(best.sp.totalAssigned).toBeLessThanOrEqual(getSkillPointBudget(45));
    expect(best.slots.weapon.subType).toBe('spear');
    for (const slot of EQUIP_SLOTS) {
      expect(best.slots[slot].level).toBeLessThanOrEqual(45);
    }
  });

  it('strictly respects locked items', () => {
    const morphStardust = db.items.find((i) => i.name === 'Morph-Stardust');
    expect(morphStardust).toBeDefined();

    const cfg = makeBaseConfig({
      level: 105,
      lockedItems: { helmet: morphStardust!.id },
    });
    const res = runOptimization(db, cfg);
    expect(res.bestBuild).not.toBeNull();
    expect(res.bestBuild!.slots.helmet.id).toBe(morphStardust!.id);
    expect(res.abilityTree).not.toBeNull();
    expect(res.abilityTree!.valid).toBe(true);
  });

  it('optimizes valid connected Ability Trees for all 5 classes across levels', () => {
    expect(getAbilityPointBudget(1)).toBe(1);
    expect(getAbilityPointBudget(10)).toBe(10);
    expect(getAbilityPointBudget(104)).toBe(45);
    expect(getAbilityPointBudget(120)).toBe(45);

    const classes: WynnClass[] = ['mage', 'archer', 'warrior', 'assassin', 'shaman'];
    for (const cls of classes) {
      const nodes = db.atrees?.[cls];
      expect(nodes && nodes.length > 60).toBe(true);

      for (const level of [20, 60, 105]) {
        const cfg = makeBaseConfig({ wynnClass: cls, level });
        const sol = optimizeAbilityTree(nodes, cfg);
        expect(sol).not.toBeNull();
        expect(sol!.valid).toBe(true);
        expect(sol!.apUsed).toBeGreaterThan(0);
        expect(sol!.apUsed).toBeLessThanOrEqual(getAbilityPointBudget(level));

        const verify = validateAbilityTree(
          nodes!,
          new Set(sol!.selectedNodeIds),
          getAbilityPointBudget(level),
          level
        );
        expect(verify.valid).toBe(true);

        // Verify monotonic level-by-level unlock order covers every selected node and every prefix is valid
        expect(sol!.unlockOrder.length).toBe(sol!.selectedNodeIds.length);
        let prevLv = 1;
        const prefixSet = new Set<number>();
        for (const step of sol!.unlockOrder) {
          expect(step.unlockLevel).toBeGreaterThanOrEqual(prevLv);
          expect(step.unlockLevel).toBeLessThanOrEqual(level);
          prevLv = step.unlockLevel;
          prefixSet.add(step.nodeId);
          const prefixValid = validateAbilityTree(
            nodes!,
            prefixSet,
            getAbilityPointBudget(step.unlockLevel),
            step.unlockLevel
          );
          expect(prefixValid.valid).toBe(true);
        }
      }
    }
  });
});
