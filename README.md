# WynnOpt — Otimizador Matemático de Builds do Wynncraft

Aplicação web 100% client-side (TypeScript + React + Web Workers) que encontra builds matematicamente otimizadas do **Wynncraft** para qualquer classe e nível de combate (1–120), usando dados reais da API v3 do Wynncraft e bônus de sets oficiais.

## Recursos

- **Multi-objetivo + Fronteira de Pareto**: ajuste pesos e restrições mínimas entre **DPS**, **EHP**, **Sustain**, **XP Bonus** e **Walk Speed**, explorando todas as soluções não-dominadas em gráfico interativo e tabela.
- **Motor Matemático Híbrido (Web Worker)**:
  - Poda exata de candidatos dominados por slot (Pareto) preservando peças de Sets (Morph, Snail, etc.).
  - Busca evolutiva multi-objetivo com reparo de Skill Points + refinamento local (*Coordinate Ascent*).
  - Fórmulas não-lineares de Spell/Melee DPS, EHP, curva exata de Skill Points (`0..150`), ordem de equipar (*bootstrap* de SP) e otimização de Powders (T4–T6).
- **Controles práticos**: toggle entre **Max Rolls (100%)** e **Average Rolls (~70%)**, filtros (Mythic, Fabled, Untradable, Quest, Dungeon), travamento de itens por slot, tema Claro/Escuro e exportação para Markdown/JSON.

## Como rodar localmente

```bash
npm install
npm run dev
```

Outros comandos:

```bash
npm run sync-db   # Sincroniza public/data/wynn-db.json direto da Wynncraft API v3
npm test          # Roda os testes unitários do motor matemático (Vitest)
npm run build     # Gera o build estático em dist/
```
