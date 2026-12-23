import {audio} from './audio';
import {spawnFloatingText, spawnParticles} from './combatSystem';
import {CONFIG} from './config';
import {Building, BuildingType, GameState} from './types';
import {canPlaceBuilding, getBuildingAt} from './worldSystem';

export function getHousingCap(state: GameState): number {
  let cap = CONFIG.start.baseHousingCap;
  for (const b of state.buildings) {
    cap += CONFIG.buildings[b.type].housingBonus;
  }
  return cap;
}

export function getWoodCap(state: GameState): number {
  let cap = CONFIG.start.baseWoodCap;
  for (const b of state.buildings) {
    cap += CONFIG.buildings[b.type].woodCapBonus;
  }
  return cap;
}

export function countBuildingsOfType(state: GameState, type: BuildingType): number {
  let count = 0;
  for (const b of state.buildings) {
    if (b.type === type) count += 1;
  }
  return count;
}

export function getManualCap(state: GameState): number {
  const pavilions = countBuildingsOfType(state, BuildingType.SCRIPTURE_PAVILION);
  return CONFIG.cultivation.baseManualCap + pavilions * CONFIG.buildings.scripture_pavilion.manualCapBonus;
}

export function getMeditationBonus(state: GameState): number {
  const arrays = countBuildingsOfType(state, BuildingType.SPIRIT_ARRAY);
  return arrays * CONFIG.buildings.spirit_array.meditationBonus;
}

export function getFoodCap(state: GameState): number {
  let cap = CONFIG.start.baseFoodCap;
  for (const b of state.buildings) {
    cap += CONFIG.buildings[b.type].foodCapBonus;
  }
  return cap;
}

export function addWood(state: GameState, amount: number): number {
  const cap = getWoodCap(state);
  const before = state.wood;
  state.wood = Math.min(cap, state.wood + amount);
  return state.wood - before;
}

export function addFood(state: GameState, amount: number): number {
  const cap = getFoodCap(state);
  const before = state.food;
  state.food = Math.min(cap, state.food + amount);
  return state.food - before;
}

export function getRepairCost(building: Building): number {
  const missing = building.maxHp - building.hp;
  if (missing <= 0) return 0;
  return Math.max(CONFIG.buildings.minRepairCost, Math.ceil(missing * CONFIG.buildings.repairWoodPerHp));
}

export function countDamagedWalls(state: GameState): number {
  let count = 0;
  for (const b of state.buildings) {
    if (b.hp < b.maxHp) count += 1;
  }
  return count;
}

export function placeBuilding(state: GameState, tx: number, ty: number, type: BuildingType): boolean {
  if (!canPlaceBuilding(state, tx, ty, type)) return false;
  const spec = CONFIG.buildings[type];
  state.wood -= spec.costWood;
  const b: Building = {
    id: state.nextId++,
    type,
    tx,
    ty,
    hp: spec.maxHp,
    maxHp: spec.maxHp,
    growth: type === BuildingType.FARM ? 0.15 : 0,
    hitFlash: 0,
  };
  state.buildings.push(b);
  spawnParticles(state, tx + 0.5, ty + 0.5, CONFIG.colors.dirtSpeck, 8, 0.8, 2.1, 0.06, 0.12, 0.22, 0.42);
  spawnFloatingText(state, tx + 0.5, ty + 0.2, `-${spec.costWood}w`, CONFIG.colors.floatingWood);
  audio.build();
  return true;
}

export function repairBuildingAt(state: GameState, tx: number, ty: number): boolean {
  const b = getBuildingAt(state, tx, ty);
  if (!b || b.hp >= b.maxHp) return false;
  const cost = getRepairCost(b);
  if (state.wood < cost) return false;
  state.wood -= cost;
  b.hp = b.maxHp;
  b.hitFlash = 0;
  spawnParticles(state, tx + 0.5, ty + 0.5, CONFIG.colors.floatingWood, 7, 0.7, 1.8, 0.05, 0.1, 0.2, 0.36);
  spawnFloatingText(state, tx + 0.5, ty + 0.2, 'Repaired', CONFIG.colors.floatingInfo);
  audio.repair();
  return true;
}

export function removeBuilding(state: GameState, buildingId: number): void {
  const idx = state.buildings.findIndex((b) => b.id === buildingId);
  if (idx === -1) return;
  const b = state.buildings[idx];
  state.buildings.splice(idx, 1);
  spawnParticles(state, b.tx + 0.5, b.ty + 0.5, CONFIG.colors.wallCap, 14, 1.2, 3.2, 0.07, 0.14, 0.28, 0.55);
  // Clamp resources only when storage is destroyed and wait for user awareness softly.
  state.wood = Math.min(state.wood, getWoodCap(state));
  state.food = Math.min(state.food, getFoodCap(state));
}

export function updateBuildings(state: GameState, dt: number): void {
  for (const b of state.buildings) {
    if (b.hitFlash > 0) {
      b.hitFlash = Math.max(0, b.hitFlash - dt);
    }
    if (b.type === BuildingType.FARM && b.growth < 1) {
      b.growth = Math.min(1, b.growth + CONFIG.buildings.farm.growRate * dt);
    }
  }
}
