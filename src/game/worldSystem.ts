import {CONFIG} from './config';
import {
  Building,
  BuildingType,
  DayPhase,
  GameMode,
  GameState,
  GrassTuft,
  GridCoord,
  Tree,
  Villager,
  VillagerRole,
} from './types';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function isInsideGrid(tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < CONFIG.grid.size && ty < CONFIG.grid.size;
}

export function isCampfireTile(tx: number, ty: number): boolean {
  return tx === CONFIG.grid.centerTile && ty === CONFIG.grid.centerTile;
}

export function distBetween(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function tileCenter(tx: number, ty: number): {x: number; y: number} {
  return {x: tx + 0.5, y: ty + 0.5};
}

export function getTreeAt(state: GameState, tx: number, ty: number): Tree | undefined {
  return state.trees.find((t) => t.tx === tx && t.ty === ty && t.wood > 0);
}

export function getBuildingAt(state: GameState, tx: number, ty: number): Building | undefined {
  return state.buildings.find((b) => b.tx === tx && b.ty === ty);
}

export function isWithinBuildRadius(tx: number, ty: number): boolean {
  const c = CONFIG.grid.centerTile;
  return distBetween(tx, ty, c, c) <= CONFIG.grid.maxCampBuildRadius;
}

export function canPlaceBuilding(state: GameState, tx: number, ty: number, type: BuildingType): boolean {
  if (!isInsideGrid(tx, ty)) return false;
  if (isCampfireTile(tx, ty)) return false;
  if (!isWithinBuildRadius(tx, ty)) return false;
  if (getBuildingAt(state, tx, ty)) return false;
  if (getTreeAt(state, tx, ty)) return false;
  const cost = CONFIG.buildings[type].costWood;
  return state.wood >= cost;
}

export function isTileBuildableShape(state: GameState, tx: number, ty: number): boolean {
  if (!isInsideGrid(tx, ty)) return false;
  if (isCampfireTile(tx, ty)) return false;
  if (!isWithinBuildRadius(tx, ty)) return false;
  if (getBuildingAt(state, tx, ty)) return false;
  if (getTreeAt(state, tx, ty)) return false;
  return true;
}

export function findNearestActiveTree(state: GameState, x: number, y: number): Tree | null {
  let best: Tree | null = null;
  let bestDist = Infinity;
  for (const tree of state.trees) {
    if (tree.wood <= 0) continue;
    const d = distBetween(x, y, tree.tx + 0.5, tree.ty + 0.5);
    if (d < bestDist) {
      bestDist = d;
      best = tree;
    }
  }
  return best;
}

export function findNearestFarm(state: GameState, x: number, y: number): Building | null {
  let best: Building | null = null;
  let bestDist = Infinity;
  for (const b of state.buildings) {
    if (b.type !== BuildingType.FARM) continue;
    const d = distBetween(x, y, b.tx + 0.5, b.ty + 0.5);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

export function createVillager(
  state: GameState,
  role: VillagerRole,
  x: number,
  y: number,
  cultivation: Villager['cultivation'] = null,
): Villager {
  const angle = Math.random() * Math.PI * 2;
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  return {
    id: state.nextId++,
    role,
    x,
    y,
    hp: CONFIG.villager.maxHp,
    maxHp: CONFIG.villager.maxHp,
    workTimer: 0,
    targetTreeId: null,
    targetBuildingId: null,
    patrolAngle: angle,
    wanderX: center.x + Math.cos(angle) * CONFIG.villager.idleWanderRadius,
    wanderY: center.y + Math.sin(angle) * CONFIG.villager.idleWanderRadius,
    wanderTimer: 1 + Math.random() * 2,
    facing: 0,
    stepPhase: Math.random() * Math.PI * 2,
    actionPulse: 0,
    hitFlash: 0,
    starved: false,
    cultivation,
  };
}

function generateTrees(nextIdStart: number, blocked: Set<string>): {trees: Tree[]; nextId: number} {
  const trees: Tree[] = [];
  let nextId = nextIdStart;
  const rng = seededRandom(CONFIG.render.grassSeed + 41);
  const c = CONFIG.grid.centerTile;

  for (let ty = 0; ty < CONFIG.grid.size; ty++) {
    for (let tx = 0; tx < CONFIG.grid.size; tx++) {
      if (blocked.has(`${tx},${ty}`)) continue;
      const dist = distBetween(tx, ty, c, c);
      if (dist < CONFIG.grid.forestInnerRadius || dist > CONFIG.grid.forestOuterRadius) continue;
      // Leave four small cardinal paths open for clear sightlines and zombie approaches.
      const dx = Math.abs(tx - c);
      const dy = Math.abs(ty - c);
      if (dx === 0 || dy === 0) continue;
      if (rng() > CONFIG.grid.treeDensity) continue;
      const woodRange = CONFIG.grid.maxTreeWood - CONFIG.grid.minTreeWood;
      const maxWood = Math.round(CONFIG.grid.minTreeWood + rng() * woodRange);
      trees.push({
        id: nextId++,
        tx,
        ty,
        wood: maxWood,
        maxWood,
        regrowTimer: 0,
        swayOffset: rng() * Math.PI * 2,
        scale: 0.88 + rng() * 0.24,
      });
    }
  }
  return {trees, nextId};
}

function generateGrassTufts(): GrassTuft[] {
  const tufts: GrassTuft[] = [];
  const rng = seededRandom(CONFIG.render.grassSeed);
  const size = CONFIG.grid.size;
  for (let i = 0; i < CONFIG.render.grassTuftCount; i++) {
    tufts.push({
      x: rng() * size,
      y: rng() * size,
      size: 0.1 + rng() * 0.14,
      shade: rng(),
    });
  }
  return tufts;
}

export function createInitialGameState(mode: GameMode, muted = false): GameState {
  let nextId = 1;
  const buildings: Building[] = [];
  const blocked = new Set<string>();
  const c = CONFIG.grid.centerTile;
  blocked.add(`${c},${c}`);

  const pushStarter = (type: BuildingType, coord: GridCoord) => {
    buildings.push({
      id: nextId++,
      type,
      tx: coord.x,
      ty: coord.y,
      hp: CONFIG.buildings[type].maxHp,
      maxHp: CONFIG.buildings[type].maxHp,
      growth: type === BuildingType.FARM ? 0.65 : 0,
      hitFlash: 0,
    });
    blocked.add(`${coord.x},${coord.y}`);
  };

  pushStarter(BuildingType.HOUSE, CONFIG.start.starterHouse);
  pushStarter(BuildingType.FARM, CONFIG.start.starterFarm);
  pushStarter(BuildingType.STORAGE, CONFIG.start.starterStorage);
  for (const wallCoord of CONFIG.start.starterWalls) {
    pushStarter(BuildingType.WALL, wallCoord);
  }

  const treeResult = generateTrees(nextId, blocked);
  nextId = treeResult.nextId;

  const state: GameState = {
    mode,
    day: 1,
    phase: DayPhase.DAY,
    phaseTimer: 0,
    phaseDuration: CONFIG.time.dayDuration,
    elapsed: 0,
    wood: CONFIG.start.wood,
    food: CONFIG.start.food,
    spiritStones: CONFIG.cultivation.startSpiritStones,
    spiritHerbs: 0,
    demonCores: 0,
    pills: 0,
    breakthroughPills: 0,
    manuals: [],
    nextId,
    trees: treeResult.trees,
    buildings,
    villagers: [],
    zombies: [],
    projectiles: [],
    particles: [],
    floatingTexts: [],
    grassTufts: generateGrassTufts(),
    waveTotalToSpawn: 0,
    waveSpawned: 0,
    waveSpawnTimer: 0,
    zombiesKilled: 0,
    peakPopulation: 0,
    selectedTool: null,
    hoverTile: null,
    cameraX: 0,
    cameraY: 0,
    zoom: 1,
    shakeMag: 0,
    hitstopTimer: 0,
    muted,
    dawnSummary: null,
  };

  const roles: VillagerRole[] = [];
  for (let i = 0; i < CONFIG.start.woodcutters; i++) roles.push(VillagerRole.WOODCUTTER);
  for (let i = 0; i < CONFIG.start.farmers; i++) roles.push(VillagerRole.FARMER);
  for (let i = 0; i < CONFIG.start.guards; i++) roles.push(VillagerRole.GUARD);

  const center = tileCenter(c, c);
  roles.forEach((role, idx) => {
    const a = (idx / Math.max(1, roles.length)) * Math.PI * 2;
    const v = createVillager(state, role, center.x + Math.cos(a) * 1.4, center.y + Math.sin(a) * 1.4);
    v.patrolAngle = a;
    state.villagers.push(v);
  });
  state.peakPopulation = state.villagers.length;

  return state;
}

export function updateTreeRegrowth(state: GameState, dt: number): void {
  for (const tree of state.trees) {
    if (tree.wood > 0) continue;
    if (getBuildingAt(state, tree.tx, tree.ty)) continue;
    tree.regrowTimer += dt;
    if (tree.regrowTimer >= CONFIG.grid.treeRegrowTime) {
      tree.wood = tree.maxWood;
      tree.regrowTimer = 0;
    }
  }
}
