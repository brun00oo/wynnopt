import {
  ATTACK_SPEED_LABELS,
  CLASS_INFO,
  EQUIP_SLOTS,
  SKILL_NAMES,
} from './constants';
import type { EvaluatedBuild, OptimizationConfig } from './types';

const SLOT_LABELS: Record<string, string> = {
  helmet: 'Helmet',
  chestplate: 'Chestplate',
  leggings: 'Leggings',
  boots: 'Boots',
  ring1: 'Ring 1',
  ring2: 'Ring 2',
  bracelet: 'Bracelet',
  necklace: 'Necklace',
  weapon: 'Weapon',
};

const ELEM_SHORT: Record<string, string> = {
  earth: 'E',
  thunder: 'T',
  water: 'W',
  fire: 'F',
  air: 'A',
};

export function formatPowdersShort(
  powders: Array<{ element: string; tier: number }> | undefined
): string {
  if (!powders || powders.length === 0) return '—';
  return powders.map((p) => `${ELEM_SHORT[p.element] || p.element[0].toUpperCase()}${p.tier}`).join('');
}

export function formatBuildMarkdown(
  build: EvaluatedBuild,
  config: OptimizationConfig
): string {
  const cls = CLASS_INFO[config.wynnClass].name;
  const lines: string[] = [
    `# WynnOpt Build — ${cls} Nível ${config.level} (${config.rollMode === 'max' ? 'Max Rolls' : 'Average Rolls'})`,
    '',
    `## Métricas Principais`,
    `- **DPS Efetivo**: ${Math.round(build.metrics.dps).toLocaleString('pt-BR')} (Spell: ${Math.round(build.metrics.spellDps).toLocaleString('pt-BR')} | Melee: ${Math.round(build.metrics.meleeDps).toLocaleString('pt-BR')})`,
    `- **EHP**: ${Math.round(build.metrics.ehp).toLocaleString('pt-BR')} (HP: ${Math.round(build.metrics.hp).toLocaleString('pt-BR')} | Def: ${build.metrics.defReductionPct.toFixed(1)}% | Agi: ${build.metrics.agiDodgePct.toFixed(1)}%)`,
    `- **Mana Líquida**: ${build.metrics.netManaPerSec >= 0 ? '+' : ''}${build.metrics.netManaPerSec.toFixed(1)}/s (MR: ${build.metrics.manaRegen}/5s | MS: ${build.metrics.manaSteal}/3s | Custo: ${build.metrics.spellCost})`,
    `- **XP Bonus**: ${build.metrics.xpBonus >= 0 ? '+' : ''}${build.metrics.xpBonus}% | **Walk Speed**: ${build.metrics.walkSpeed >= 0 ? '+' : ''}${build.metrics.walkSpeed}% | **Attack Speed**: ${ATTACK_SPEED_LABELS[build.metrics.effectiveAttackSpeed]}`,
    '',
    `## Equipamentos`,
  ];

  for (const slot of EQUIP_SLOTS) {
    const item = build.slots[slot];
    const p =
      slot === 'weapon'
        ? formatPowdersShort(build.powders.weapon)
        : slot === 'helmet' || slot === 'chestplate' || slot === 'leggings' || slot === 'boots'
          ? formatPowdersShort(build.powders.armour[slot])
          : '—';
    const pSuffix = p !== '—' ? ` [${p}]` : '';
    lines.push(`- **${SLOT_LABELS[slot]}**: ${item.name} (Lv.${item.level} ${item.tier})${pSuffix}`);
  }

  lines.push('');
  lines.push(`## Skill Points (${build.sp.totalAssigned}/${build.sp.budget} atribuídos)`);
  for (let i = 0; i < 5; i++) {
    lines.push(
      `- **${SKILL_NAMES[i]}**: ${build.sp.assigned[i]} atribuídos + ${build.sp.bonus[i]} bônus = **${build.sp.total[i]}**`
    );
  }

  lines.push('');
  lines.push(
    `## Ordem de Equipar: ${build.sp.equipOrder.map((s) => `${SLOT_LABELS[s]} (${build.slots[s].name})`).join(' → ')}`
  );

  if (build.activeSets.length > 0) {
    lines.push('');
    lines.push(`## Sets Ativos`);
    for (const s of build.activeSets) {
      lines.push(`- **${s.name}** (${s.count} peças)`);
    }
  }

  return lines.join('\n');
}
