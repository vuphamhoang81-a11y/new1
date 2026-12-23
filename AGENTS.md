# Timberhold — Project Rules

## Game Spec
- Mobile-friendly 2D top-down colony survival game.
- Tech: TypeScript + HTML5 Canvas, no backend.
- UI language: English.
- Original name and art using simple geometric shapes.

## Core Loop
- **Day**: Assign villagers (`woodcutter`, `farmer`, `guard`) and construct buildings.
- **Night**: Zombies spawn at the perimeter and attack walls and villagers. Guards defend.
- **Dawn**: Villagers eat daily or starve (damage/death). New villagers arrive if surplus food and housing allow.
- **Buildings**: `house` (housing cap), `farm` (food production), `storage` (wood/food cap), `wall` (defense barrier).
- **Lose condition**: Game over when all villagers die.

## Architecture
- One file per system under `src/game/`:
  - `config.ts` — all numeric constants, costs, stats, timings, scaling, and palette colors
  - `types.ts` — shared TypeScript types and enums
  - `audio.ts` — synthesized Web Audio SFX
  - `worldSystem.ts` — map generation, grid math, placement rules
  - `timeSystem.ts` — day/night cycle and dawn resolution
  - `villagerSystem.ts` — villager role AI, movement, gathering, combat
  - `buildingSystem.ts` — building placement, repair, caps, destruction
  - `zombieSystem.ts` — wave spawning, movement, attacks
  - `combatSystem.ts` — projectiles, hit detection, particles, camera shake
  - `inputSystem.ts` — touch, mouse, and keyboard input
  - `renderSystem.ts` — 2D Canvas rendering
  - `gameEngine.ts` — loop, state machine, system orchestration
- All tunable numbers belong in `src/game/config.ts`.

## Agent Working Rules
- Edit only files needed.
- No unrequested features.
- Reply in under 50 words.
