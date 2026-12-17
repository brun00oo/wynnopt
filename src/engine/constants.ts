import type {
  ArchetypePreset,
  AttackSpeed,
  ElementType,
  EquipSlot,
  WynnClass,
} from './types';

export const EQUIP_SLOTS: EquipSlot[] = [
  'helmet',
  'chestplate',
  'leggings',
  'boots',
  'ring1',
  'ring2',
  'bracelet',
  'necklace',
  'weapon',
];

export const SLOT_LABELS: Record<EquipSlot,string> = {
  helmet:'Capacete', chestplate:'Peitoral', leggings:'Calças', boots:'Botas',
  ring1:'Anel 1', ring2:'Anel 2', bracelet:'Pulseira', necklace:'Colar', weapon:'Arma'
};

export const ARMOUR_SLOTS = ['helmet', 'chestplate', 'leggings', 'boots'] as const;

export const SKILL_NAMES = ['STR', 'DEX', 'INT', 'DEF', 'AGI'] as const;
export const SKILL_FULL_NAMES = [
  'Strength',
  'Dexterity',
  'Intelligence',
  'Defence',
  'Agility',
] as const;

export const SKILL_RAW_ID_KEYS = [
  'rawStrength',
  'rawDexterity',
  'rawIntelligence',
  'rawDefence',
  'rawAgility',
] as const;

export const ELEMENTS: ElementType[] = ['earth', 'thunder', 'water', 'fire', 'air'];

export const CLASS_INFO: Record<
  WynnClass,
  {
    name: string;
    weaponSubType: string;
    weaponLabel: string;
    baseDefMult: number;
    color: string;
  }
> = {
  mage: {
    name: 'Mage',
    weaponSubType: 'wand',
    weaponLabel: 'Wand',
    baseDefMult: 0.8,
    color: '#38bdf8',
  },
  archer: {
    name: 'Archer',
    weaponSubType: 'bow',
    weaponLabel: 'Bow',
    baseDefMult: 0.7,
    color: '#4ade80',
  },
  warrior: {
    name: 'Warrior',
    weaponSubType: 'spear',
    weaponLabel: 'Spear',
    baseDefMult: 1.2,
    color: '#f87171',
  },
  assassin: {
    name: 'Assassin',
    weaponSubType: 'dagger',
    weaponLabel: 'Dagger',
    baseDefMult: 1.0,
    color: '#c084fc',
  },
  shaman: {
    name: 'Shaman',
    weaponSubType: 'relik',
    weaponLabel: 'Relik',
    baseDefMult: 0.6,
    color: '#2dd4bf',
  },
};

export const ATTACK_SPEED_ORDER: AttackSpeed[] = [
  'superSlow',
  'verySlow',
  'slow',
  'normal',
  'fast',
  'veryFast',
  'superFast',
];

export const ATTACK_SPEED_MULT: Record<AttackSpeed, number> = {
  superSlow: 0.51,
  verySlow: 0.83,
  slow: 1.5,
  normal: 2.05,
  fast: 2.5,
  veryFast: 3.1,
  superFast: 4.3,
};

export const ATTACK_SPEED_LABELS: Record<AttackSpeed, string> = {
  superSlow: 'Super Slow',
  verySlow: 'Very Slow',
  slow: 'Slow',
  normal: 'Normal',
  fast: 'Fast',
  veryFast: 'Very Fast',
  superFast: 'Super Fast',
};

export interface PowderStats {
  element: ElementType;
  tier: 4 | 5 | 6;
  minDmg: number;
  maxDmg: number;
  conversion: number; // fraction of neutral damage converted (0..1)
  armourDef: number;
  armourWeakDef: number;
}

export const POWDER_DATA: Record<ElementType, Record<4 | 5 | 6, PowderStats>> = {
  earth: {
    4: { element: 'earth', tier: 4, minDmg: 11, maxDmg: 14, conversion: 0.31, armourDef: 8, armourWeakDef: -3 },
    5: { element: 'earth', tier: 5, minDmg: 15, maxDmg: 18, conversion: 0.38, armourDef: 11, armourWeakDef: -4 },
    6: { element: 'earth', tier: 6, minDmg: 18, maxDmg: 22, conversion: 0.46, armourDef: 15, armourWeakDef: -5 },
  },
  thunder: {
    4: { element: 'thunder', tier: 4, minDmg: 3, maxDmg: 24, conversion: 0.17, armourDef: 7, armourWeakDef: -2 },
    5: { element: 'thunder', tier: 5, minDmg: 4, maxDmg: 32, conversion: 0.22, armourDef: 10, armourWeakDef: -3 },
    6: { element: 'thunder', tier: 6, minDmg: 5, maxDmg: 40, conversion: 0.28, armourDef: 14, armourWeakDef: -5 },
  },
  water: {
    4: { element: 'water', tier: 4, minDmg: 8, maxDmg: 11, conversion: 0.21, armourDef: 7, armourWeakDef: -2 },
    5: { element: 'water', tier: 5, minDmg: 10, maxDmg: 14, conversion: 0.26, armourDef: 10, armourWeakDef: -3 },
    6: { element: 'water', tier: 6, minDmg: 13, maxDmg: 17, conversion: 0.32, armourDef: 13, armourWeakDef: -5 },
  },
  fire: {
    4: { element: 'fire', tier: 4, minDmg: 9, maxDmg: 12, conversion: 0.24, armourDef: 9, armourWeakDef: -3 },
    5: { element: 'fire', tier: 5, minDmg: 12, maxDmg: 15, conversion: 0.3, armourDef: 12, armourWeakDef: -4 },
    6: { element: 'fire', tier: 6, minDmg: 15, maxDmg: 19, conversion: 0.37, armourDef: 16, armourWeakDef: -5 },
  },
  air: {
    4: { element: 'air', tier: 4, minDmg: 10, maxDmg: 11, conversion: 0.22, armourDef: 8, armourWeakDef: -3 },
    5: { element: 'air', tier: 5, minDmg: 13, maxDmg: 15, conversion: 0.28, armourDef: 11, armourWeakDef: -4 },
    6: { element: 'air', tier: 6, minDmg: 16, maxDmg: 18, conversion: 0.35, armourDef: 14, armourWeakDef: -5 },
  },
};

export const ARCHETYPE_PRESETS: ArchetypePreset[] = [
  // Mage
  {
    id: 'mage-riftwalker',
    name: 'Riftwalker (Meteor / Winded)',
    wynnClass: 'mage',
    playstyle: 'spell',
    description: 'Foco em dano explosivo de Meteor + escalonamento Winded.',
    spellMult: 5.0,
    spellConversions: { earth: 0.3, fire: 0.3 },
    castsPerSecond: 1.15,
    baseSpellCost: 8,
    primarySpellSlot: 3,
    meleeMult: 1.0,
    ehpMult: 1.0,
  },
  {
    id: 'mage-lightbender',
    name: 'Light Bender (Ophanim)',
    wynnClass: 'mage',
    playstyle: 'hybrid',
    description: 'Alta sobrevivência, cura constante e DPS híbrido via Orbs.',
    spellMult: 3.4,
    spellConversions: { water: 0.4, air: 0.2 },
    castsPerSecond: 1.0,
    baseSpellCost: 6,
    primarySpellSlot: 1,
    meleeMult: 1.5,
    ehpMult: 1.25,
  },
  {
    id: 'mage-arcanist',
    name: 'Arcanist (Spell Spam)',
    wynnClass: 'mage',
    playstyle: 'spell',
    description: 'Spam contínuo de magias com altíssimo consumo e retorno de mana.',
    spellMult: 5.4,
    spellConversions: { fire: 0.35, water: 0.25 },
    castsPerSecond: 1.4,
    baseSpellCost: 9,
    primarySpellSlot: 3,
    meleeMult: 0.8,
    ehpMult: 0.9,
  },

  // Archer
  {
    id: 'archer-boltslinger',
    name: 'Boltslinger (Arrow Storm)',
    wynnClass: 'archer',
    playstyle: 'spell',
    description: 'Rajada massiva de projéteis com altíssimo DPS em alvo único.',
    spellMult: 5.5,
    spellConversions: { thunder: 0.25, fire: 0.15 },
    castsPerSecond: 1.25,
    baseSpellCost: 6,
    primarySpellSlot: 1,
    meleeMult: 1.2,
    ehpMult: 0.95,
  },
  {
    id: 'archer-sharpshooter',
    name: 'Sharpshooter (Phantom Ray)',
    wynnClass: 'archer',
    playstyle: 'spell',
    description: 'Dano concentrado de longa distância com multiplicador elevado.',
    spellMult: 6.2,
    spellConversions: { air: 0.3, thunder: 0.2 },
    castsPerSecond: 0.95,
    baseSpellCost: 7,
    primarySpellSlot: 3,
    meleeMult: 1.0,
    ehpMult: 1.0,
  },
  {
    id: 'archer-trapper',
    name: 'Trapper (Bomb / Mines)',
    wynnClass: 'archer',
    playstyle: 'hybrid',
    description: 'Controle de área e explosões em cadeia com bom equilíbrio.',
    spellMult: 4.3,
    spellConversions: { earth: 0.25, fire: 0.25 },
    castsPerSecond: 1.1,
    baseSpellCost: 8,
    primarySpellSlot: 3,
    meleeMult: 1.35,
    ehpMult: 1.05,
  },

  // Warrior
  {
    id: 'warrior-fallen',
    name: 'Fallen (Uppercut / Corrupted)',
    wynnClass: 'warrior',
    playstyle: 'hybrid',
    description: 'Alto risco e altíssimo dano com Uppercut e golpes corpo a corpo.',
    spellMult: 4.8,
    spellConversions: { earth: 0.25, fire: 0.25 },
    castsPerSecond: 1.15,
    baseSpellCost: 9,
    primarySpellSlot: 3,
    meleeMult: 1.85,
    ehpMult: 0.85,
  },
  {
    id: 'warrior-battlemonk',
    name: 'Battle Monk (Spell Cycle)',
    wynnClass: 'warrior',
    playstyle: 'spell',
    description: 'Mobilidade alta e ciclos rápidos de Bash/Uppercut.',
    spellMult: 4.2,
    spellConversions: { air: 0.3, earth: 0.2 },
    castsPerSecond: 1.35,
    baseSpellCost: 6,
    primarySpellSlot: 1,
    meleeMult: 1.15,
    ehpMult: 1.05,
  },
  {
    id: 'warrior-paladin',
    name: 'Paladin (Tank / Bruiser)',
    wynnClass: 'warrior',
    playstyle: 'melee',
    description: 'Máxima sobrevivência (EHP) e dano consistente de melee.',
    spellMult: 2.8,
    spellConversions: { fire: 0.3, earth: 0.2 },
    castsPerSecond: 0.8,
    baseSpellCost: 6,
    primarySpellSlot: 1,
    meleeMult: 1.65,
    ehpMult: 1.35,
  },

  // Assassin
  {
    id: 'assassin-shadestepper',
    name: 'Shadestepper (Backstab / Spin)',
    wynnClass: 'assassin',
    playstyle: 'hybrid',
    description: 'Burst crítico massivo combinando Spin Attack e ataques básicos.',
    spellMult: 4.6,
    spellConversions: { thunder: 0.3, earth: 0.2 },
    castsPerSecond: 1.1,
    baseSpellCost: 6,
    primarySpellSlot: 1,
    meleeMult: 1.9,
    ehpMult: 0.95,
  },
  {
    id: 'assassin-acrobat',
    name: 'Acrobat (Lacerate / Jasmine)',
    wynnClass: 'assassin',
    playstyle: 'spell',
    description: 'Combate aéreo contínuo com spam rápido de magias.',
    spellMult: 4.9,
    spellConversions: { air: 0.35, water: 0.25 },
    castsPerSecond: 1.4,
    baseSpellCost: 6,
    primarySpellSlot: 1,
    meleeMult: 0.9,
    ehpMult: 1.05,
  },
  {
    id: 'assassin-trickster',
    name: 'Trickster (Clones / Heavy)',
    wynnClass: 'assassin',
    playstyle: 'melee',
    description: 'Alta mitigação com clones e DPS melee pesado.',
    spellMult: 3.3,
    spellConversions: { thunder: 0.25, air: 0.25 },
    castsPerSecond: 0.95,
    baseSpellCost: 7,
    primarySpellSlot: 3,
    meleeMult: 1.8,
    ehpMult: 1.25,
  },

  // Shaman
  {
    id: 'shaman-summoner',
    name: 'Summoner (Puppets / Aura)',
    wynnClass: 'shaman',
    playstyle: 'spell',
    description: 'Dano contínuo de invocações e Aura em área.',
    spellMult: 4.7,
    spellConversions: { water: 0.3, earth: 0.2 },
    castsPerSecond: 1.15,
    baseSpellCost: 8,
    primarySpellSlot: 3,
    meleeMult: 1.0,
    ehpMult: 1.05,
  },
  {
    id: 'shaman-ritualist',
    name: 'Ritualist (Masks / Aura)',
    wynnClass: 'shaman',
    playstyle: 'hybrid',
    description: 'Versátil entre dano de Aura, velocidade e sobrevivência.',
    spellMult: 4.2,
    spellConversions: { air: 0.25, water: 0.25 },
    castsPerSecond: 1.2,
    baseSpellCost: 8,
    primarySpellSlot: 3,
    meleeMult: 1.45,
    ehpMult: 1.15,
  },
  {
    id: 'shaman-acolyte',
    name: 'Acolyte (Blood Pool / Aura)',
    wynnClass: 'shaman',
    playstyle: 'spell',
    description: 'Altíssimo dano de Aura sustentado por roubo de vida e cura.',
    spellMult: 5.5,
    spellConversions: { water: 0.35, fire: 0.25 },
    castsPerSecond: 1.3,
    baseSpellCost: 8,
    primarySpellSlot: 3,
    meleeMult: 0.9,
    ehpMult: 1.1,
  },
];

/**
 * Exact Wynncraft non-linear Skill Point percentage curve (capped at 150 SP -> ~80.8%).
 */
const SP_TABLE: number[] = (() => {
  const arr = new Array<number>(151);
  arr[0] = 0;
  let power = 1;
  let sum = 0;
  for (let i = 1; i <= 150; i++) {
    sum += power;
    power *= 0.9908;
    arr[i] = sum * 0.009908;
  }
  return arr;
})();

export function skillPointsToPct(sp: number): number {
  if (sp <= 0) return 0;
  const clamped = Math.min(150, Math.floor(sp));
  return SP_TABLE[clamped];
}

/**
 * Total assignable Skill Points at a given combat level.
 * Wynncraft grants 2 SP per level up from level 2 to 101 (capped at 200 SP).
 */
export function getSkillPointBudget(level: number): number {
  if (level <= 1) return 0;
  return Math.min(200, (level - 1) * 2);
}

/**
 * Base player HP before gear at a given combat level.
 */
export function getBasePlayerHp(level: number): number {
  return 5 + level * 5;
}
