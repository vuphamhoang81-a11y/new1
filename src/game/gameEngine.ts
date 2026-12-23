import {audio} from './audio';
import {
  countBuildingsOfType,
  countDamagedWalls,
  getFoodCap,
  getHousingCap,
  getManualCap,
  getMeditationBonus,
  getWoodCap,
  placeBuilding,
  repairBuildingAt,
  updateBuildings,
} from './buildingSystem';
import {spawnFloatingText, spawnParticles, updateCombatEffects} from './combatSystem';
import {CONFIG} from './config';
import {
  brewBreakthroughPill,
  canBrewBreakthroughPill,
  chooseCultivationPath,
  equipManual,
  getCultivatorHudList,
  performBreakthrough,
  toggleCultivatorMeditation,
  useHealingPill,
} from './cultivationSystem';
import {InputSystem} from './inputSystem';
import {CameraTransform, canSmartRepairAtTile, computeCameraTransform, renderGame} from './renderSystem';
import {startNight, updateTimeCycle} from './timeSystem';
import {
  BuildingType,
  BuildTool,
  CultivationPath,
  GameMode,
  GameState,
  HudSnapshot,
  ManualId,
  VillagerRole,
} from './types';
import {countRoles, reassignRole, updateVillagers} from './villagerSystem';
import {createInitialGameState, updateTreeRegrowth} from './worldSystem';
import {updateZombies} from './zombieSystem';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private state: GameState;
  private input: InputSystem;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudTimer = 0;
  private viewWidth = 1;
  private viewHeight = 1;
  private lastTransform: CameraTransform;
  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context.');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;
    this.state = createInitialGameState(GameMode.TITLE_MENU, false);
    this.lastTransform = computeCameraTransform(this.state, this.viewWidth, this.viewHeight);

    this.input = new InputSystem(
      canvas,
      () => this.state,
      () => this.lastTransform,
      {
        onTileTap: (tx, ty) => this.handleTileTap(tx, ty),
        onStartOrConfirm: () => this.startGame(),
        onTogglePause: () => this.togglePause(),
        onCancelTool: () => this.setSelectedTool(null),
        onSelectTool: (tool) => this.toggleTool(tool),
        onToggleMute: () => this.toggleMute(),
        onStartNight: () => this.triggerNightNow(),
      },
    );
  }

  public mount(): void {
    this.updateCanvasSize();
    this.resizeObserver = new ResizeObserver(() => this.updateCanvasSize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    this.input.attach();
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public unmount(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.input.detach();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private updateCanvasSize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewWidth = width;
    this.viewHeight = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public startGame(): void {
    audio.unlock();
    audio.click();
    this.state = createInitialGameState(GameMode.PLAYING, this.state.muted);
    this.emitHud();
  }

  public quitToTitle(): void {
    audio.click();
    this.state = createInitialGameState(GameMode.TITLE_MENU, this.state.muted);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.state.mode === GameMode.PLAYING) {
      this.state.mode = GameMode.PAUSED;
      audio.click();
      this.emitHud();
    } else if (this.state.mode === GameMode.PAUSED) {
      this.state.mode = GameMode.PLAYING;
      audio.click();
      this.lastTimestamp = performance.now();
      this.emitHud();
    }
  }

  public toggleMute(): void {
    const next = !this.state.muted;
    this.state.muted = next;
    audio.setMuted(next);
    if (!next) {
      audio.unlock();
      audio.click();
    }
    this.emitHud();
  }

  public assignRole(role: VillagerRole, delta: 1 | -1): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    if (reassignRole(this.state, role, delta)) {
      this.emitHud();
    }
  }

  public toggleTool(tool: BuildTool): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    audio.click();
    this.state.selectedTool = this.state.selectedTool === tool ? null : tool;
    this.emitHud();
  }

  public setSelectedTool(tool: BuildTool): void {
    this.state.selectedTool = tool;
    this.emitHud();
  }

  public triggerNightNow(): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    startNight(this.state);
    this.emitHud();
  }

  public toggleMeditate(villagerId: number): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    if (toggleCultivatorMeditation(this.state, villagerId)) {
      this.emitHud();
    }
  }

  public breakthrough(villagerId: number): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    const v = performBreakthrough(this.state, villagerId);
    if (v && v.cultivation) {
      spawnParticles(this.state, v.x, v.y, CONFIG.colors.realmGoldenCore, 16, 1.0, 2.8, 0.06, 0.12, 0.35, 0.65);
      spawnFloatingText(this.state, v.x, v.y - 0.5, 'Breakthrough!', CONFIG.colors.realmGoldenCore);
      this.emitHud();
    }
  }

  public pickPath(villagerId: number, path: CultivationPath): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    if (chooseCultivationPath(this.state, villagerId, path)) {
      this.emitHud();
    }
  }

  public equipManual(villagerId: number, manualId: ManualId): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    if (equipManual(this.state, villagerId, manualId)) {
      this.emitHud();
    }
  }

  public usePill(): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    if (useHealingPill(this.state)) {
      this.emitHud();
    }
  }

  public brewBreakthroughPill(): void {
    if (this.state.mode !== GameMode.PLAYING) return;
    audio.unlock();
    if (brewBreakthroughPill(this.state)) {
      this.emitHud();
    }
  }

  private handleTileTap(tx: number, ty: number): void {
    audio.unlock();
    const tool = this.state.selectedTool;
    if (tool === 'repair') {
      if (repairBuildingAt(this.state, tx, ty)) {
        this.emitHud();
      }
      return;
    }

    if (tool !== null) {
      if (placeBuilding(this.state, tx, ty, tool as BuildingType)) {
        this.emitHud();
      }
      return;
    }

    // Smart tap: repair damaged walls/buildings directly even with no tool active.
    if (canSmartRepairAtTile(this.state, tx, ty)) {
      if (repairBuildingAt(this.state, tx, ty)) {
        this.emitHud();
      }
    }
  }

  private loop = (timestamp: number): void => {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.time.maxFrameDt);

    this.step(dt);
    this.lastTransform = renderGame(this.ctx, this.state, this.viewWidth, this.viewHeight);

    this.hudTimer += dt;
    if (this.hudTimer >= CONFIG.time.hudSyncInterval) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    this.state.elapsed += dt;

    if (this.state.mode === GameMode.TITLE_MENU) {
      // Gentle living outpost animation behind the title lockup.
      this.state.cameraX = Math.sin(this.state.elapsed * CONFIG.time.titlePanSpeed) * CONFIG.time.titlePanAmplitude;
      this.state.cameraY = Math.cos(this.state.elapsed * CONFIG.time.titlePanSpeed * 0.7) * (CONFIG.time.titlePanAmplitude * 0.6);
      updateBuildings(this.state, dt);
      updateVillagers(this.state, dt, false);
      updateCombatEffects(this.state, dt);
      return;
    }

    if (this.state.mode !== GameMode.PLAYING) {
      return;
    }

    if (this.state.hitstopTimer > 0) {
      this.state.hitstopTimer = Math.max(0, this.state.hitstopTimer - dt);
      return;
    }

    updateTreeRegrowth(this.state, dt);
    updateBuildings(this.state, dt);
    updateTimeCycle(this.state, dt);
    updateVillagers(this.state, dt, true);
    updateZombies(this.state, dt);
    updateCombatEffects(this.state, dt);

    if (this.state.villagers.length === 0) {
      this.state.mode = GameMode.GAME_OVER;
      this.state.selectedTool = null;
      audio.gameOver();
      this.emitHud();
    }
  }

  private emitHud(): void {
    const roles = countRoles(this.state);
    const cultivators = getCultivatorHudList(this.state);
    const remainingToSpawn = Math.max(0, this.state.waveTotalToSpawn - this.state.waveSpawned);
    const snapshot: HudSnapshot = {
      mode: this.state.mode,
      day: this.state.day,
      phase: this.state.phase,
      phaseProgress: Math.min(1, this.state.phaseTimer / Math.max(0.01, this.state.phaseDuration)),
      wood: this.state.wood,
      woodCap: getWoodCap(this.state),
      food: this.state.food,
      foodCap: getFoodCap(this.state),
      spiritStones: this.state.spiritStones,
      spiritHerbs: this.state.spiritHerbs,
      demonCores: this.state.demonCores,
      pills: this.state.pills,
      breakthroughPills: this.state.breakthroughPills,
      manuals: [...this.state.manuals],
      manualCap: getManualCap(this.state),
      meditationSpeedBonusPct: Math.round(getMeditationBonus(this.state) * 100),
      hasAlchemyRoom: countBuildingsOfType(this.state, BuildingType.ALCHEMY_ROOM) > 0,
      hasScripturePavilion: countBuildingsOfType(this.state, BuildingType.SCRIPTURE_PAVILION) > 0,
      canBrewBreakthroughPill: canBrewBreakthroughPill(this.state),
      population: this.state.villagers.length,
      housingCap: getHousingCap(this.state),
      woodcutters: roles.woodcutters,
      farmers: roles.farmers,
      guards: roles.guards,
      explorers: roles.explorers,
      meditators: roles.meditators,
      zombiesRemaining: this.state.zombies.length + remainingToSpawn,
      selectedTool: this.state.selectedTool,
      damagedWallCount: countDamagedWalls(this.state),
      muted: this.state.muted,
      zombiesKilled: this.state.zombiesKilled,
      peakPopulation: this.state.peakPopulation,
      cultivators,
      breakthroughReadyCount: cultivators.filter((c) => c.canBreakthrough).length,
      pathChoiceCount: cultivators.filter((c) => c.needsPathChoice).length,
      hasInjuredVillager: this.state.villagers.some((v) => v.hp < v.maxHp),
      dawnSummary: this.state.dawnSummary
        ? {
            day: this.state.dawnSummary.day,
            foodEaten: this.state.dawnSummary.foodEaten,
            starvedCount: this.state.dawnSummary.starvedCount,
            diedCount: this.state.dawnSummary.diedCount,
            arrivedCount: this.state.dawnSummary.arrivedCount,
            newRoot: this.state.dawnSummary.newRoot,
          }
        : null,
    };
    this.onHudUpdate(snapshot);
  }
}
