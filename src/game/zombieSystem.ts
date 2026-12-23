import {audio} from './audio';
import {removeBuilding} from './buildingSystem';
import {addShake, spawnFloatingText, spawnParticles} from './combatSystem';
import {CONFIG} from './config';
import {getDamageReduction} from './cultivationSystem';
import {Building, BuildingType, GameState, Villager, Zombie, ZombieKind} from './types';
import {distBetween, tileCenter} from './worldSystem';

export function prepareNightWave(state: GameState): void {
  const rawCount = CONFIG.zombie.baseWaveCount + (state.day - 1) * CONFIG.zombie.waveCountPerDay;
  state.waveTotalToSpawn = Math.round(rawCount);
  state.waveSpawned = 0;
  state.waveSpawnTimer = 0.4;
}

function pickZombieKind(day: number): ZombieKind {
  const r = Math.random();
  if (day >= CONFIG.zombie.bruteUnlockDay && r < CONFIG.zombie.bruteChance) {
    return ZombieKind.BRUTE;
  }
  if (day >= CONFIG.zombie.runnerUnlockDay && r < CONFIG.zombie.bruteChance + CONFIG.zombie.runnerChance) {
    return ZombieKind.RUNNER;
  }
  return ZombieKind.SHAMBLER;
}

function spawnZombie(state: GameState): void {
  const side = Math.floor(Math.random() * 4);
  const max = CONFIG.grid.size - CONFIG.zombie.spawnInset;
  const min = CONFIG.zombie.spawnInset;
  const t = min + Math.random() * (max - min);
  let x: number = min;
  let y: number = t;
  if (side === 1) {
    x = max;
    y = t;
  } else if (side === 2) {
    x = t;
    y = min;
  } else if (side === 3) {
    x = t;
    y = max;
  }

  const kind = pickZombieKind(state.day);
  const base = CONFIG.zombie[kind];
  const hpMult = 1 + (state.day - 1) * CONFIG.zombie.hpScalePerDay;
  const maxHp = Math.round(base.hp * hpMult);

  const z: Zombie = {
    id: state.nextId++,
    kind,
    x,
    y,
    hp: maxHp,
    maxHp,
    speed: base.speed,
    damage: base.damage,
    attackCooldown: base.attackCooldown,
    attackTimer: 0,
    windupDuration: base.windupDuration,
    windupProgress: 0,
    radius: base.radius,
    attackRange: base.attackRange,
    facing: 0,
    stepPhase: Math.random() * Math.PI * 2,
    hitFlash: 0,
    targetKey: null,
  };
  state.zombies.push(z);
}

function findZombieTarget(
  state: GameState,
  z: Zombie,
): {x: number; y: number; villager: Villager | null; building: Building | null; dist: number} | null {
  let bestVillager: Villager | null = null;
  let bestVillagerDist = Infinity;
  for (const v of state.villagers) {
    const d = distBetween(z.x, z.y, v.x, v.y);
    if (d < bestVillagerDist) {
      bestVillagerDist = d;
      bestVillager = v;
    }
  }

  let bestBuilding: Building | null = null;
  let bestBuildingScore = Infinity;
  let bestBuildingDist = Infinity;
  for (const b of state.buildings) {
    const bx = b.tx + 0.5;
    const by = b.ty + 0.5;
    const d = distBetween(z.x, z.y, bx, by);
    // Prioritize walls directly in front of the zombie's path.
    const wallBonus = b.type === BuildingType.WALL ? 0.85 : 1.0 + CONFIG.zombie.targetBuildingPenalty;
    const score = d * wallBonus;
    if (score < bestBuildingScore) {
      bestBuildingScore = score;
      bestBuildingDist = d;
      bestBuilding = b;
    }
  }

  if (bestBuilding && bestBuildingDist <= bestVillagerDist + 0.65) {
    return {
      x: bestBuilding.tx + 0.5,
      y: bestBuilding.ty + 0.5,
      villager: null,
      building: bestBuilding,
      dist: bestBuildingDist,
    };
  }

  if (bestVillager) {
    return {
      x: bestVillager.x,
      y: bestVillager.y,
      villager: bestVillager,
      building: null,
      dist: bestVillagerDist,
    };
  }

  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  return {
    x: center.x,
    y: center.y,
    villager: null,
    building: null,
    dist: distBetween(z.x, z.y, center.x, center.y) * CONFIG.zombie.targetCampfireWeight,
  };
}

function findBlockingWallOnStep(state: GameState, nx: number, ny: number, radius: number): Building | null {
  for (const b of state.buildings) {
    if (b.type !== BuildingType.WALL) continue;
    const bx = b.tx + 0.5;
    const by = b.ty + 0.5;
    if (Math.abs(nx - bx) < 0.5 + radius * 0.7 && Math.abs(ny - by) < 0.5 + radius * 0.7) {
      return b;
    }
  }
  return null;
}

export function updateZombies(state: GameState, dt: number): void {
  // Wave spawning during night.
  if (state.waveSpawned < state.waveTotalToSpawn) {
    state.waveSpawnTimer -= dt;
    if (state.waveSpawnTimer <= 0) {
      spawnZombie(state);
      state.waveSpawned += 1;
      const windowSec = CONFIG.time.nightDuration * CONFIG.zombie.waveSpawnWindowFactor;
      const interval = Math.max(CONFIG.zombie.minSpawnInterval, windowSec / Math.max(1, state.waveTotalToSpawn));
      state.waveSpawnTimer = interval * (0.8 + Math.random() * 0.4);
    }
  }

  for (let i = state.zombies.length - 1; i >= 0; i--) {
    const z = state.zombies[i];
    if (z.hitFlash > 0) z.hitFlash = Math.max(0, z.hitFlash - dt);
    if (z.attackTimer > 0) z.attackTimer = Math.max(0, z.attackTimer - dt);

    const target = findZombieTarget(state, z);
    if (!target) continue;

    const dx = target.x - z.x;
    const dy = target.y - z.y;
    const d = Math.hypot(dx, dy) || 1;
    z.facing = Math.atan2(dy, dx);

    const inAttackRange = d <= z.attackRange;
    if (inAttackRange) {
      if (z.attackTimer <= 0) {
        z.windupProgress += dt / z.windupDuration;
        if (z.windupProgress >= 1) {
          z.windupProgress = 0;
          z.attackTimer = z.attackCooldown;
          applyZombieAttack(state, z, target.building, target.villager);
        }
      }
    } else {
      z.windupProgress = Math.max(0, z.windupProgress - dt * 3);
      const stepX = (dx / d) * z.speed * dt;
      const stepY = (dy / d) * z.speed * dt;
      const nx = z.x + stepX;
      const ny = z.y + stepY;

      const blockingWall = findBlockingWallOnStep(state, nx, ny, z.radius);
      if (blockingWall) {
        // Stop against wall and swing at it.
        if (z.attackTimer <= 0) {
          z.windupProgress += dt / z.windupDuration;
          if (z.windupProgress >= 1) {
            z.windupProgress = 0;
            z.attackTimer = z.attackCooldown;
            applyZombieAttack(state, z, blockingWall, null);
          }
        }
      } else {
        z.x = nx;
        z.y = ny;
        z.stepPhase += dt * z.speed * 5.2;
      }
    }
  }

  // Light separation so zombies don't stack identically.
  for (let i = 0; i < state.zombies.length; i++) {
    for (let j = i + 1; j < state.zombies.length; j++) {
      const a = state.zombies[i];
      const b = state.zombies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.35;
        const ux = dx / dist;
        const uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }
}

function applyZombieAttack(
  state: GameState,
  z: Zombie,
  building: Building | null,
  villager: Villager | null,
): void {
  if (building) {
    building.hp -= z.damage;
    building.hitFlash = 0.14;
    spawnParticles(state, building.tx + 0.5, building.ty + 0.5, CONFIG.colors.wallCap, 4, 0.7, 1.8, 0.05, 0.09, 0.16, 0.3);
    if (building.hp <= 0) {
      addShake(state, CONFIG.combat.shakeWallBreak);
      state.hitstopTimer = Math.max(state.hitstopTimer, CONFIG.combat.hitstopHeavy);
      audio.wallBreak();
      removeBuilding(state, building.id);
    } else {
      audio.hit();
    }
    return;
  }

  if (villager) {
    const dr = getDamageReduction(villager);
    const dmg = Math.max(1, Math.round(z.damage * (1 - dr)));
    villager.hp -= dmg;
    villager.hitFlash = CONFIG.villager.hitFlashDuration;
    addShake(state, CONFIG.combat.shakeVillagerHit);
    spawnParticles(state, villager.x, villager.y, CONFIG.colors.floatingDamage, 5, 0.7, 2.0, 0.05, 0.09, 0.18, 0.34);
    spawnFloatingText(state, villager.x, villager.y - 0.35, `-${dmg}`, CONFIG.colors.floatingDamage);
    audio.villagerHurt();
    if (villager.hp <= 0) {
      const idx = state.villagers.findIndex((v) => v.id === villager.id);
      if (idx !== -1) state.villagers.splice(idx, 1);
    }
  }
}

export function retreatZombiesAtDawn(state: GameState): void {
  for (const z of state.zombies) {
    spawnParticles(state, z.x, z.y, CONFIG.colors.zombieShambler, 6, 0.5, 1.5, 0.06, 0.11, 0.25, 0.45);
  }
  state.zombies = [];
  state.projectiles = [];
  state.waveSpawned = 0;
  state.waveTotalToSpawn = 0;
}
