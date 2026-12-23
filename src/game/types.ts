export enum GameMode {
  TITLE_MENU = 'TITLE_MENU',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER',
}

export enum DayPhase {
  DAY = 'DAY',
  NIGHT = 'NIGHT',
}

export enum VillagerRole {
  WOODCUTTER = 'woodcutter',
  FARMER = 'farmer',
  GUARD = 'guard',
  MEDITATE = 'meditate',
  EXPLORE = 'explore',
}

export enum SpiritRoot {
  MIXED = 'mixed',
  DUAL = 'dual',
  SINGLE = 'single',
  HEAVENLY = 'heavenly',
}

export enum CultivationRealm {
  MORTAL = 'mortal',
  QI_REFINING = 'qi_refining',
  FOUNDATION = 'foundation',
  GOLDEN_CORE = 'golden_core',
}

export enum CultivationPath {
  SWORD = 'sword',
  BODY = 'body',
  ALCHEMY = 'alchemy',
}

export enum ManualId {
  GALE_BLADE = 'gale_blade',
  HEAVEN_CLEAVE = 'heaven_cleave',
  IRON_SKIN = 'iron_skin',
  TITAN_FRAME = 'titan_frame',
  MENDING_MIST = 'mending_mist',
  SPIRIT_BREW = 'spirit_brew',
}

export interface CultivationState {
  root: SpiritRoot;
  realm: CultivationRealm;
  xp: number;
  pulseTimer: number;
  path: CultivationPath | null;
  manual: ManualId | null;
  healTimer: number;
  pillTimer: number;
}

export enum BuildingType {
  HOUSE = 'house',
  FARM = 'farm',
  STORAGE = 'storage',
  WALL = 'wall',
  SPIRIT_ARRAY = 'spirit_array',
  ALCHEMY_ROOM = 'alchemy_room',
  SCRIPTURE_PAVILION = 'scripture_pavilion',
}

export type BuildTool = BuildingType | 'repair' | null;

export enum ZombieKind {
  SHAMBLER = 'shambler',
  RUNNER = 'runner',
  BRUTE = 'brute',
}

export interface GridCoord {
  x: number;
  y: number;
}

export interface Tree {
  id: number;
  tx: number;
  ty: number;
  wood: number;
  maxWood: number;
  regrowTimer: number;
  swayOffset: number;
  scale: number;
}

export interface Building {
  id: number;
  type: BuildingType;
  tx: number;
  ty: number;
  hp: number;
  maxHp: number;
  growth: number;
  hitFlash: number;
}

export interface Villager {
  id: number;
  role: VillagerRole;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  workTimer: number;
  targetTreeId: number | null;
  targetBuildingId: number | null;
  patrolAngle: number;
  wanderX: number;
  wanderY: number;
  wanderTimer: number;
  facing: number;
  stepPhase: number;
  actionPulse: number;
  hitFlash: number;
  starved: boolean;
  cultivation: CultivationState | null;
}

export interface Zombie {
  id: number;
  kind: ZombieKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackTimer: number;
  windupDuration: number;
  windupProgress: number;
  radius: number;
  attackRange: number;
  facing: number;
  stepPhase: number;
  hitFlash: number;
  targetKey: string | null;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  life: number;
  angle: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface GrassTuft {
  x: number;
  y: number;
  size: number;
  shade: number;
}

export interface DawnSummary {
  day: number;
  foodEaten: number;
  starvedCount: number;
  diedCount: number;
  arrivedCount: number;
  newRoot: SpiritRoot | null;
  timer: number;
}

export interface GameState {
  mode: GameMode;
  day: number;
  phase: DayPhase;
  phaseTimer: number;
  phaseDuration: number;
  elapsed: number;
  wood: number;
  food: number;
  spiritStones: number;
  spiritHerbs: number;
  demonCores: number;
  pills: number;
  breakthroughPills: number;
  manuals: ManualId[];
  nextId: number;
  trees: Tree[];
  buildings: Building[];
  villagers: Villager[];
  zombies: Zombie[];
  projectiles: Projectile[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  grassTufts: GrassTuft[];
  waveTotalToSpawn: number;
  waveSpawned: number;
  waveSpawnTimer: number;
  zombiesKilled: number;
  peakPopulation: number;
  selectedTool: BuildTool;
  hoverTile: GridCoord | null;
  cameraX: number;
  cameraY: number;
  zoom: number;
  shakeMag: number;
  hitstopTimer: number;
  muted: boolean;
  dawnSummary: DawnSummary | null;
}

export interface CultivatorHudInfo {
  id: number;
  root: SpiritRoot;
  speedMult: number;
  realm: CultivationRealm;
  path: CultivationPath | null;
  manual: ManualId | null;
  needsPathChoice: boolean;
  xp: number;
  xpRequired: number;
  stoneCost: number;
  canBreakthrough: boolean;
  usesBreakthroughPill: boolean;
  meditating: boolean;
  damageMult: number;
  maxHp: number;
  damageReduction: number;
}

export interface HudSnapshot {
  mode: GameMode;
  day: number;
  phase: DayPhase;
  phaseProgress: number;
  wood: number;
  woodCap: number;
  food: number;
  foodCap: number;
  spiritStones: number;
  spiritHerbs: number;
  demonCores: number;
  pills: number;
  breakthroughPills: number;
  manuals: ManualId[];
  manualCap: number;
  meditationSpeedBonusPct: number;
  hasAlchemyRoom: boolean;
  hasScripturePavilion: boolean;
  canBrewBreakthroughPill: boolean;
  population: number;
  housingCap: number;
  woodcutters: number;
  farmers: number;
  guards: number;
  explorers: number;
  meditators: number;
  zombiesRemaining: number;
  selectedTool: BuildTool;
  damagedWallCount: number;
  muted: boolean;
  zombiesKilled: number;
  peakPopulation: number;
  cultivators: CultivatorHudInfo[];
  breakthroughReadyCount: number;
  pathChoiceCount: number;
  hasInjuredVillager: boolean;
  dawnSummary: {
    day: number;
    foodEaten: number;
    starvedCount: number;
    diedCount: number;
    arrivedCount: number;
    newRoot: SpiritRoot | null;
  } | null;
}
