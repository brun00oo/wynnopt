import fs from 'node:fs/promises';
import path from 'node:path';

const WYNN_API_URL = 'https://api.wynncraft.com/v3/item/database?fullResult';
const WYNNBUILDER_DATA_INDEX =
  'https://api.github.com/repos/hppeng-wynn/hppeng-wynn.github.io/contents/data';
const WYNNBUILDER_RAW_BASE =
  'https://raw.githubusercontent.com/hppeng-wynn/hppeng-wynn.github.io/master/data';

const WEAPON_TO_CLASS = {
  wand: 'mage',
  bow: 'archer',
  spear: 'warrior',
  dagger: 'assassin',
  relik: 'shaman',
};

const SET_KEY_MAP = {
  aDamPct: 'airDamage',
  aDefPct: 'airDefence',
  aMdRaw: 'rawAirMainAttackDamage',
  agi: 'rawAgility',
  atkTier: 'rawAttackSpeed',
  damPct: 'damage',
  damRaw: 'rawDamage',
  def: 'rawDefence',
  dex: 'rawDexterity',
  eDamPct: 'earthDamage',
  eDefPct: 'earthDefence',
  eSteal: 'stealing',
  expd: 'exploding',
  fDamPct: 'fireDamage',
  fDamRaw: 'rawFireDamage',
  fDefPct: 'fireDefence',
  healPct: 'healingEfficiency',
  hpBonus: 'rawHealth',
  hpbonus: 'rawHealth',
  hprPct: 'healthRegen',
  hprRaw: 'healthRegenRaw',
  int: 'rawIntelligence',
  jh: 'jumpHeight',
  lb: 'lootBonus',
  ls: 'lifeSteal',
  mainAttackRange: 'mainAttackRange',
  maxMana: 'rawMaxMana',
  mdPct: 'mainAttackDamage',
  mdRaw: 'rawMainAttackDamage',
  mr: 'manaRegen',
  ms: 'manaSteal',
  poison: 'poison',
  rDefPct: 'elementalDefence',
  rSdPct: 'elementalSpellDamage',
  rSdRaw: 'rawElementalSpellDamage',
  ref: 'reflection',
  sdPct: 'spellDamage',
  sdRaw: 'rawSpellDamage',
  slowEnemy: 'slowEnemy',
  spPct1: '1stSpellCost',
  spPct2: '2ndSpellCost',
  spPct3: '3rdSpellCost',
  spPct4: '4thSpellCost',
  spRaw1: 'raw1stSpellCost',
  spRaw2: 'raw2ndSpellCost',
  spRaw3: 'raw3rdSpellCost',
  spRaw4: 'raw4thSpellCost',
  spd: 'walkSpeed',
  sprint: 'sprint',
  sprintReg: 'sprintRegen',
  str: 'rawStrength',
  tDamPct: 'thunderDamage',
  tDamRaw: 'rawThunderDamage',
  tDefPct: 'thunderDefence',
  thorns: 'thorns',
  wDamPct: 'waterDamage',
  wDefPct: 'waterDefence',
  xpb: 'combatExperience',
};

function parseDmgRange(val) {
  if (!val) return undefined;
  if (typeof val === 'number') return [val, val];
  const min = typeof val.min === 'number' ? val.min : val.raw ?? 0;
  const max = typeof val.max === 'number' ? val.max : val.raw ?? min;
  if (min === 0 && max === 0) return undefined;
  return [min, max];
}

function parseIds(rawIds) {
  if (!rawIds || typeof rawIds !== 'object') return {};
  const out = {};
  for (const [k, v] of Object.entries(rawIds)) {
    if (typeof v === 'number') {
      if (v !== 0) out[k] = v;
    } else if (v && typeof v === 'object') {
      const min = v.min ?? v.raw ?? 0;
      const raw = v.raw ?? min;
      const max = v.max ?? raw;
      if (min === raw && raw === max) {
        if (raw !== 0) out[k] = raw;
      } else {
        out[k] = [min, raw, max];
      }
    }
  }
  return out;
}

function stripHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<\/br>/gi, ' · ')
    .replace(/<[^>]+>/g, '')
    .replace(/&emsp;|&ensp;|&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/( · )+/g, ' · ')
    .replace(/^ · | · $/g, '')
    .trim();
}

const WYNN_CLASSES = ['mage', 'archer', 'warrior', 'assassin', 'shaman'];

async function fetchOfficialAbilityTrees() {
  const atrees = {};
  for (const cls of WYNN_CLASSES) {
    const res = await fetch(`https://api.wynncraft.com/v3/ability/tree/${cls}`);
    if (!res.ok) {
      console.warn(`Warning: Failed to fetch API v3 ability tree for ${cls} (${res.status})`);
      continue;
    }
    const data = await res.json();

    // Map internal archetype keys (e.g. "blitz") -> display name (e.g. "Riftwalker")
    const archKeyToName = {};
    for (const [k, v] of Object.entries(data.archetypes || {})) {
      archKeyToName[k] = stripHtml(v.name);
    }
    const archNames = Object.values(archKeyToName).filter(Boolean);

    // Flatten all pages into a keyed map first
    const rawByKey = new Map();
    const orderedKeys = [];
    const pageKeys = Object.keys(data.pages || {}).sort((a, b) => Number(a) - Number(b));
    for (const pKey of pageKeys) {
      const pageNum = Number(pKey);
      const pageObj = data.pages[pKey] || {};
      for (const [abKey, ab] of Object.entries(pageObj)) {
        if (rawByKey.has(abKey)) continue;
        rawByKey.set(abKey, { abKey, pageNum, ab });
        orderedKeys.push(abKey);
      }
    }

    // Assign stable numeric IDs (0 = root at page 1, lowest y)
    orderedKeys.sort((a, b) => {
      const na = rawByKey.get(a);
      const nb = rawByKey.get(b);
      const ra = (na.pageNum - 1) * 6 + ((na.ab.coordinates?.y ?? 1) - 1);
      const rb = (nb.pageNum - 1) * 6 + ((nb.ab.coordinates?.y ?? 1) - 1);
      return ra - rb || (na.ab.coordinates?.x ?? 5) - (nb.ab.coordinates?.x ?? 5);
    });

    const keyToId = new Map(orderedKeys.map((k, idx) => [k, idx]));

    // Build parent lists by inverting `links`
    const parentsById = new Map(orderedKeys.map((_, idx) => [idx, new Set()]));
    for (const abKey of orderedKeys) {
      const parentId = keyToId.get(abKey);
      const { ab } = rawByKey.get(abKey);
      for (const targetKey of ab.links || []) {
        if (!targetKey || !keyToId.has(targetKey)) continue;
        const childId = keyToId.get(targetKey);
        if (childId !== parentId) {
          parentsById.get(childId).add(parentId);
        }
      }
    }

    // Ensure only node 0 is a root; if any node has both a link and parent, keep directed DAG order (parent.row <= child.row if cycle)
    const nodes = orderedKeys.map((abKey) => {
      const id = keyToId.get(abKey);
      const { pageNum, ab } = rawByKey.get(abKey);
      const col = Math.max(0, Math.min(8, (ab.coordinates?.x ?? 5) - 1));
      const row = (pageNum - 1) * 6 + Math.max(0, (ab.coordinates?.y ?? 1) - 1);

      const descLines = (ab.description || []).map(stripHtml).filter(Boolean);
      const desc = descLines.join(' · ');

      // Detect archetype from description ("<Name> Archetype")
      let archetype;
      for (const aName of archNames) {
        if (descLines.some((l) => l.toLowerCase() === `${aName.toLowerCase()} archetype`)) {
          archetype = aName;
          break;
        }
      }

      const reqs = ab.requirements || {};
      const cost = typeof reqs.ABILITY_POINTS === 'number' ? reqs.ABILITY_POINTS : 1;
      const minLevel = typeof reqs.COMBAT_LEVEL === 'number' ? reqs.COMBAT_LEVEL : undefined;
      const archetypeReq = reqs.ARCHETYPE?.amount ?? undefined;
      const archetypeReqName = reqs.ARCHETYPE?.name
        ? archKeyToName[reqs.ARCHETYPE.name] || reqs.ARCHETYPE.name
        : undefined;

      const dependencies = (reqs.NODE || [])
        .map((k) => keyToId.get(k))
        .filter((nid) => nid !== undefined && nid !== id);

      const blockers = (ab.locks || [])
        .map((k) => keyToId.get(k))
        .filter((nid) => nid !== undefined && nid !== id);

      const parents = Array.from(parentsById.get(id) || []);

      return {
        id,
        name: stripHtml(ab.name) || abKey,
        desc,
        cost,
        row,
        col,
        parents,
        dependencies,
        blockers,
        ...(archetype ? { archetype } : {}),
        ...(archetypeReq ? { archetypeReq } : {}),
        ...(archetypeReqName ? { archetypeReqName } : {}),
        ...(minLevel ? { minLevel } : {}),
        effects: [],
        properties: {},
      };
    });

    // Break any accidental mutual parent cycles by keeping edges from earlier/higher rows
    const rowById = new Map(nodes.map((n) => [n.id, n.row]));
    for (const n of nodes) {
      if (n.id === 0) {
        n.parents = [];
        continue;
      }
      const acyclicParents = n.parents.filter((pid) => {
        const pRow = rowById.get(pid) ?? 0;
        return pRow < n.row || (pRow === n.row && pid < n.id);
      });
      if (acyclicParents.length > 0) n.parents = acyclicParents;
    }

    atrees[cls] = nodes;
  }
  return atrees;
}

async function fetchWynnbuilderData() {
  try {
    const idxRes = await fetch(WYNNBUILDER_DATA_INDEX, {
      headers: { 'User-Agent': 'wynn-math-optimizer-sync' },
    });
    let version = '2.1.6.0';
    if (idxRes.ok) {
      const dirs = await idxRes.json();
      const versions = dirs
        .map((d) => d.name)
        .filter((n) => /^\d+\.\d+/.test(n))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (versions.length > 0) version = versions[versions.length - 1];
    }
    const [itemsRes, atrees] = await Promise.all([
      fetch(`${WYNNBUILDER_RAW_BASE}/${version}/items.json`),
      fetchOfficialAbilityTrees(),
    ]);
    if (!itemsRes.ok) throw new Error(`items.json HTTP ${itemsRes.status}`);
    const data = await itemsRes.json();
    const setsOut = {};
    for (const [setName, setDef] of Object.entries(data.sets || {})) {
      const bonuses = (setDef.bonuses || []).map((tierBonus) => {
        const mapped = {};
        let illegal = false;
        for (const [k, v] of Object.entries(tierBonus)) {
          if (k === 'illegal') {
            illegal = Boolean(v);
            continue;
          }
          const canonical = SET_KEY_MAP[k] || k;
          if (typeof v === 'number' && v !== 0) {
            mapped[canonical] = (mapped[canonical] || 0) + v;
          }
        }
        return illegal ? { ...mapped, illegal: 1 } : mapped;
      });
      setsOut[setName] = {
        items: setDef.items || [],
        bonuses,
      };
    }

    return { version, sets: setsOut, atrees };
  } catch (err) {
    console.warn('Warning: Failed to fetch Wynnbuilder/Ability data:', err.message);
    return { version: 'none', sets: {}, atrees: {} };
  }
}

async function main() {
  console.log('Fetching Wynncraft API v3 item database...');
  const res = await fetch(WYNN_API_URL);
  if (!res.ok) throw new Error(`Wynncraft API returned ${res.status}`);
  const rawDb = await res.json();

  console.log('Fetching Wynnbuilder set bonuses and ability trees...');
  const { version: setsVersion, sets, atrees } = await fetchWynnbuilderData();

  const items = [];
  let maxLevel = 106;

  for (const [key, raw] of Object.entries(rawDb)) {
    if (!raw || !['weapon', 'armour', 'accessory'].includes(raw.type)) continue;
    const subType = raw.subType;
    if (!subType) continue;

    const slot = raw.type === 'weapon' ? 'weapon' : subType;
    const level = raw.requirements?.level ?? 1;
    if (level > maxLevel) maxLevel = level;

    const classReq =
      raw.requirements?.classRequirement ||
      (raw.type === 'weapon' ? WEAPON_TO_CLASS[subType] : undefined);

    const reqs = [
      raw.requirements?.strength ?? 0,
      raw.requirements?.dexterity ?? 0,
      raw.requirements?.intelligence ?? 0,
      raw.requirements?.defence ?? 0,
      raw.requirements?.agility ?? 0,
    ];
    const hasReqs = reqs.some((r) => r > 0);

    const base = {};
    if (raw.base) {
      if (raw.base.baseHealth) base.hp = raw.base.baseHealth;
      const nDmg = parseDmgRange(raw.base.baseDamage);
      const eDmg = parseDmgRange(raw.base.baseEarthDamage);
      const tDmg = parseDmgRange(raw.base.baseThunderDamage);
      const wDmg = parseDmgRange(raw.base.baseWaterDamage);
      const fDmg = parseDmgRange(raw.base.baseFireDamage);
      const aDmg = parseDmgRange(raw.base.baseAirDamage);
      if (nDmg) base.nDmg = nDmg;
      if (eDmg) base.eDmg = eDmg;
      if (tDmg) base.tDmg = tDmg;
      if (wDmg) base.wDmg = wDmg;
      if (fDmg) base.fDmg = fDmg;
      if (aDmg) base.aDmg = aDmg;
      if (raw.base.baseEarthDefence) base.eDef = raw.base.baseEarthDefence;
      if (raw.base.baseThunderDefence) base.tDef = raw.base.baseThunderDefence;
      if (raw.base.baseWaterDefence) base.wDef = raw.base.baseWaterDefence;
      if (raw.base.baseFireDefence) base.fDef = raw.base.baseFireDefence;
      if (raw.base.baseAirDefence) base.aDef = raw.base.baseAirDefence;
    }

    const restriction =
      raw.restriction === 'quest_item'
        ? 'quest'
        : raw.restriction === 'untradable'
          ? 'untradable'
          : 'none';

    const item = {
      id: raw.internalName || raw.displayName || key,
      name: raw.displayName || raw.internalName || key,
      type: raw.type,
      slot,
      subType,
      tier: raw.tier || 'normal',
      level,
      ...(classReq ? { classReq } : {}),
      ...(hasReqs ? { reqs } : {}),
      restriction,
      dropRestriction: raw.dropRestriction || 'normal',
      powderSlots: raw.powderSlots ?? 0,
      ...(raw.attackSpeed ? { attackSpeed: raw.attackSpeed } : {}),
      ...(raw.sets?.length ? { sets: raw.sets } : {}),
      ...(Object.keys(base).length ? { base } : {}),
      ids: parseIds(raw.identifications),
    };

    items.push(item);
  }

  // Sort items deterministically by level then name
  items.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const payload = {
    meta: {
      syncedAt: new Date().toISOString(),
      source: WYNN_API_URL,
      setsVersion,
      itemCount: items.length,
      setCount: Object.keys(sets).length,
      atreeNodeCount: Object.values(atrees).reduce((s, arr) => s + arr.length, 0),
      maxLevel,
    },
    sets,
    atrees,
    items,
  };

  const outPath = path.resolve(process.cwd(), 'public', 'data', 'wynn-db.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  const jsonStr = JSON.stringify(payload);
  await fs.writeFile(outPath, jsonStr, 'utf8');

  const sizeMb = (Buffer.byteLength(jsonStr, 'utf8') / (1024 * 1024)).toFixed(2);
  console.log(
    `Synced ${items.length} gear items, ${Object.keys(sets).length} sets & ${payload.meta.atreeNodeCount} ability tree nodes (max level ${maxLevel}) -> ${outPath} (${sizeMb} MB)`
  );
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
