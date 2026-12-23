import {audio} from './audio';
import {getHousingCap} from './buildingSystem';
import {spawnFloatingText, spawnParticles} from './combatSystem';
import {CONFIG} from './config';
import {createCultivationState, rollSpiritRoot} from './cultivationSystem';
import {DayPhase, GameState, SpiritRoot, VillagerRole} from './types';
import {createVillager, tileCenter} from './worldSystem';
import {prepareNightWave, retreatZombiesAtDawn} from './zombieSystem';

export function startNight(state: GameState): void {
  if (state.phase === DayPhase.NIGHT) return;
  state.phase = DayPhase.NIGHT;
  state.phaseTimer = 0;
  state.phaseDuration = CONFIG.time.nightDuration;
  prepareNightWave(state);
  audio.dusk();
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  spawnFloatingText(state, center.x, center.y - 1.1, `Night ${state.day}`, CONFIG.colors.floatingInfo);
}

function resolveDawn(state: GameState): void {
  retreatZombiesAtDawn(state);
  state.day += 1;
  state.phase = DayPhase.DAY;
  state.phaseTimer = 0;
  state.phaseDuration = CONFIG.time.dayDuration;

  const need = state.villagers.length * CONFIG.villager.dailyFoodPerVillager;
  const eaten = Math.min(state.food, need);
  state.food -= eaten;
  const unfed = need - eaten;

  let starvedCount = 0;
  let diedCount = 0;
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);

  for (let i = state.villagers.length - 1; i >= 0; i--) {
    const v = state.villagers[i];
    if (i >= state.villagers.length - unfed) {
      v.starved = true;
      v.hp -= CONFIG.villager.starvationDamage;
      v.hitFlash = CONFIG.villager.hitFlashDuration;
      starvedCount += 1;
      if (v.hp <= 0) {
        state.villagers.splice(i, 1);
        diedCount += 1;
      }
    } else {
      v.starved = false;
      v.hp = Math.min(v.maxHp, v.hp + CONFIG.villager.healAtDawnFed);
    }
  }

  // New villager arrives if housing capacity and food surplus allow.
  let arrivedCount = 0;
  let newRoot: SpiritRoot | null = null;
  const housingCap = getHousingCap(state);
  const surplusNeeded = state.villagers.length + CONFIG.villager.arrivalFoodSurplus;
  if (state.villagers.length > 0 && state.villagers.length < housingCap && state.food >= surplusNeeded && starvedCount === 0) {
    const a = Math.random() * Math.PI * 2;
    newRoot = rollSpiritRoot();
    const cultivation = newRoot ? createCultivationState(newRoot) : null;
    const newcomer = createVillager(
      state,
      newRoot ? VillagerRole.MEDITATE : VillagerRole.WOODCUTTER,
      center.x + Math.cos(a) * 1.1,
      center.y + Math.sin(a) * 1.1,
      cultivation,
    );
    state.villagers.push(newcomer);
    arrivedCount = 1;
    spawnParticles(
      state,
      newcomer.x,
      newcomer.y,
      newRoot ? CONFIG.colors.floatingStone : CONFIG.colors.floatingFood,
      newRoot ? 12 : 8,
      0.7,
      2.1,
      0.05,
      0.11,
      0.28,
      0.55,
    );
    spawnFloatingText(
      state,
      newcomer.x,
      newcomer.y - 0.5,
      newRoot ? `+1 ${newRoot[0].toUpperCase()}${newRoot.slice(1)} Root` : '+1 Villager',
      newRoot ? CONFIG.colors.floatingStone : CONFIG.colors.floatingFood,
    );
  }

  if (state.villagers.length > state.peakPopulation) {
    state.peakPopulation = state.villagers.length;
  }

  state.dawnSummary = {
    day: state.day,
    foodEaten: eaten,
    starvedCount,
    diedCount,
    arrivedCount,
    newRoot,
    timer: CONFIG.time.dawnToastDuration,
  };

  if (state.villagers.length > 0) {
    audio.dawn();
  }
}

export function updateTimeCycle(state: GameState, dt: number): void {
  if (state.dawnSummary) {
    state.dawnSummary.timer -= dt;
    if (state.dawnSummary.timer <= 0) {
      state.dawnSummary = null;
    }
  }

  state.phaseTimer += dt;
  if (state.phase === DayPhase.DAY) {
    if (state.phaseTimer >= state.phaseDuration) {
      startNight(state);
    }
  } else {
    const allSpawned = state.waveSpawned >= state.waveTotalToSpawn;
    const allCleared = allSpawned && state.zombies.length === 0;
    if (allCleared || state.phaseTimer >= state.phaseDuration) {
      resolveDawn(state);
    }
  }
}

export function getLightingFactor(state: GameState): {nightAlpha: number; duskAlpha: number} {
  const progress = Math.min(1, state.phaseTimer / Math.max(0.01, state.phaseDuration));
  if (state.phase === DayPhase.DAY) {
    if (progress < CONFIG.time.dawnBlendDuration) {
      const k = 1 - progress / CONFIG.time.dawnBlendDuration;
      return {
        nightAlpha: k * CONFIG.render.nightOverlayMaxAlpha * 0.45,
        duskAlpha: k * CONFIG.render.duskWarmthMaxAlpha,
      };
    }
    if (progress > CONFIG.time.duskBlendStart) {
      const k = (progress - CONFIG.time.duskBlendStart) / (1 - CONFIG.time.duskBlendStart);
      return {
        nightAlpha: k * CONFIG.render.nightOverlayMaxAlpha * 0.55,
        duskAlpha: Math.sin(k * Math.PI) * CONFIG.render.duskWarmthMaxAlpha,
      };
    }
    return {nightAlpha: 0, duskAlpha: 0};
  }

  // Smooth settle into midnight during night.
  const rampIn = Math.min(1, progress / 0.14);
  const rampOut = progress > 0.88 ? (1 - progress) / 0.12 : 1;
  const depth = Math.min(rampIn, rampOut);
  return {
    nightAlpha: CONFIG.render.nightOverlayMaxAlpha * (0.55 + 0.45 * depth),
    duskAlpha: (1 - depth) * CONFIG.render.duskWarmthMaxAlpha * 0.7,
  };
}
