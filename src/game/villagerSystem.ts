import {audio} from './audio';
import {addFood, addWood, getMeditationBonus} from './buildingSystem';
import {fireArrow, spawnFloatingText, spawnParticles} from './combatSystem';
import {CONFIG} from './config';
import {advanceMeditation, getAttackCooldown, getCombatDamage, updateAlchemyBehavior} from './cultivationSystem';
import {resolveExpedition} from './exploreSystem';
import {DayPhase, GameState, Villager, VillagerRole, Zombie} from './types';
import {distBetween, findNearestActiveTree, findNearestFarm, tileCenter} from './worldSystem';

const ASSIGNABLE_ROLES: VillagerRole[] = [
  VillagerRole.WOODCUTTER,
  VillagerRole.FARMER,
  VillagerRole.GUARD,
  VillagerRole.EXPLORE,
];

function roleCount(counts: {woodcutters: number; farmers: number; guards: number; explorers: number}, role: VillagerRole): number {
  if (role === VillagerRole.WOODCUTTER) return counts.woodcutters;
  if (role === VillagerRole.FARMER) return counts.farmers;
  if (role === VillagerRole.EXPLORE) return counts.explorers;
  return counts.guards;
}

export function countRoles(state: GameState): {
  woodcutters: number;
  farmers: number;
  guards: number;
  explorers: number;
  meditators: number;
} {
  let woodcutters = 0;
  let farmers = 0;
  let guards = 0;
  let explorers = 0;
  let meditators = 0;
  for (const v of state.villagers) {
    if (v.role === VillagerRole.WOODCUTTER) woodcutters += 1;
    else if (v.role === VillagerRole.FARMER) farmers += 1;
    else if (v.role === VillagerRole.EXPLORE) explorers += 1;
    else if (v.role === VillagerRole.GUARD) guards += 1;
    else meditators += 1;
  }
  return {woodcutters, farmers, guards, explorers, meditators};
}

export function reassignRole(state: GameState, targetRole: VillagerRole, delta: 1 | -1): boolean {
  if (state.villagers.length === 0) return false;
  if (delta === -1) {
    const candidate = state.villagers.find((v) => v.role === targetRole);
    if (!candidate) return false;
    const counts = countRoles(state);
    const others = ASSIGNABLE_ROLES.filter((r) => r !== targetRole && r !== VillagerRole.EXPLORE);
    const pick = others.reduce((a, b) => (roleCount(counts, a) <= roleCount(counts, b) ? a : b));
    candidate.role = pick;
    candidate.workTimer = 0;
    candidate.targetTreeId = null;
    candidate.targetBuildingId = null;
    audio.click();
    return true;
  }

  // Delta === +1: borrow a villager from the largest other work/guard/explore role.
  const counts = countRoles(state);
  const others = ASSIGNABLE_ROLES.filter((r) => r !== targetRole);
  const donorRole = others.reduce((a, b) => (roleCount(counts, a) >= roleCount(counts, b) ? a : b));
  const donor = state.villagers.find((v) => v.role === donorRole);
  if (!donor) return false;
  donor.role = targetRole;
  donor.workTimer = 0;
  donor.targetTreeId = null;
  donor.targetBuildingId = null;
  audio.click();
  return true;
}

function moveToward(state: GameState, v: Villager, tx: number, ty: number, dt: number, speedMult = 1): boolean {
  const dx = tx - v.x;
  const dy = ty - v.y;
  const d = Math.hypot(dx, dy);
  if (d <= CONFIG.villager.workReachDist * 0.4) {
    return true;
  }
  const speed = CONFIG.villager.speed * speedMult;
  const step = Math.min(d, speed * dt);
  const nx = v.x + (dx / d) * step;
  const ny = v.y + (dy / d) * step;

  // Keep villagers inside grid margins.
  const pad = CONFIG.grid.edgeBufferTiles;
  const max = CONFIG.grid.size - pad;
  v.x = Math.max(pad, Math.min(max, nx));
  v.y = Math.max(pad, Math.min(max, ny));
  v.facing = Math.atan2(dy, dx);
  v.stepPhase += dt * speed * 4.5;

  // Small separation keeps overlapping villagers readable.
  for (const other of state.villagers) {
    if (other.id === v.id) continue;
    const ox = v.x - other.x;
    const oy = v.y - other.y;
    const od = Math.hypot(ox, oy);
    const minD = CONFIG.villager.radius * 1.9;
    if (od > 0.001 && od < minD) {
      const push = (minD - od) * 0.25;
      v.x += (ox / od) * push;
      v.y += (oy / od) * push;
    }
  }
  void state;
  return d <= CONFIG.villager.workReachDist;
}

function findNearestZombie(state: GameState, x: number, y: number, maxRange: number): Zombie | null {
  let best: Zombie | null = null;
  let bestDist = maxRange;
  for (const z of state.zombies) {
    const d = distBetween(x, y, z.x, z.y);
    if (d <= bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

function updateGuard(state: GameState, v: Villager, dt: number): void {
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  const nearestEnemy = findNearestZombie(state, v.x, v.y, CONFIG.villager.guardRange);

  if (nearestEnemy) {
    v.facing = Math.atan2(nearestEnemy.y - v.y, nearestEnemy.x - v.x);
    v.workTimer -= dt;
    if (v.workTimer <= 0) {
      fireArrow(state, v.x, v.y, nearestEnemy, getCombatDamage(v));
      v.workTimer = getAttackCooldown(v);
      v.actionPulse = 1;
    }
    return;
  }

  // Slowly patrol a defensive ring around the central campfire.
  const patrolSpeed = state.phase === DayPhase.NIGHT ? 0.55 : 0.26;
  v.patrolAngle += patrolSpeed * dt;
  const px = center.x + Math.cos(v.patrolAngle) * CONFIG.villager.guardPatrolRadius;
  const py = center.y + Math.sin(v.patrolAngle) * CONFIG.villager.guardPatrolRadius;
  moveToward(state, v, px, py, dt, state.phase === DayPhase.NIGHT ? CONFIG.villager.nightSpeedBoost : 0.85);
}

function updateWorkerAtNight(state: GameState, v: Villager, dt: number): void {
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  const danger = findNearestZombie(state, v.x, v.y, CONFIG.villager.fleeDistance);
  if (danger) {
    const dx = v.x - danger.x;
    const dy = v.y - danger.y;
    const len = Math.hypot(dx, dy) || 1;
    moveToward(state, v, center.x + (dx / len) * 1.1, center.y + (dy / len) * 1.1, dt, CONFIG.villager.nightSpeedBoost);
    return;
  }

  // Shelter gently near the campfire.
  v.wanderTimer -= dt;
  if (v.wanderTimer <= 0) {
    const a = Math.random() * Math.PI * 2;
    v.wanderX = center.x + Math.cos(a) * CONFIG.villager.idleWanderRadius * 0.72;
    v.wanderY = center.y + Math.sin(a) * CONFIG.villager.idleWanderRadius * 0.72;
    v.wanderTimer = 2.2 + Math.random() * 2.5;
  }
  moveToward(state, v, v.wanderX, v.wanderY, dt, 0.7);
}

function updateWoodcutter(state: GameState, v: Villager, dt: number, allowAudio: boolean): void {
  let tree = v.targetTreeId !== null ? state.trees.find((t) => t.id === v.targetTreeId && t.wood > 0) ?? null : null;
  if (!tree) {
    tree = findNearestActiveTree(state, v.x, v.y);
    v.targetTreeId = tree ? tree.id : null;
  }
  if (!tree) {
    updateWorkerAtNight(state, v, dt);
    return;
  }

  const tx = tree.tx + 0.5;
  const ty = tree.ty + 0.5;
  const arrived = moveToward(state, v, tx, ty, dt, 1);
  if (arrived) {
    v.facing = Math.atan2(ty - v.y, tx - v.x);
    v.workTimer += dt;
    if (v.workTimer >= CONFIG.villager.chopInterval) {
      v.workTimer = 0;
      v.actionPulse = 1;
      const chopped = Math.min(CONFIG.villager.chopYield, tree.wood);
      tree.wood -= chopped;
      const gained = addWood(state, chopped);
      spawnParticles(state, tx, ty, CONFIG.colors.treeTrunk, 4, 0.6, 1.5, 0.04, 0.08, 0.16, 0.3);
      if (allowAudio) {
        if (gained > 0) {
          spawnFloatingText(state, tx, ty - 0.35, `+${gained}w`, CONFIG.colors.floatingWood);
        }
        audio.chop();
      }
      if (tree.wood <= 0) {
        v.targetTreeId = null;
      }
    }
  }
}

function updateFarmer(state: GameState, v: Villager, dt: number, allowAudio: boolean): void {
  const farm = findNearestFarm(state, v.x, v.y);
  if (farm) {
    const fx = farm.tx + 0.5;
    const fy = farm.ty + 0.5;
    const arrived = moveToward(state, v, fx, fy, dt, 1);
    if (arrived) {
      v.workTimer += dt;
      if (v.workTimer >= CONFIG.villager.farmInterval) {
        v.workTimer = 0;
        v.actionPulse = 1;
        const yieldAmt =
          farm.growth >= 0.75
            ? CONFIG.villager.farmYield + Math.round(CONFIG.buildings.farm.harvestBonus)
            : CONFIG.villager.farmYield;
        farm.growth = Math.max(0.25, farm.growth - 0.55);
        const gained = addFood(state, yieldAmt);
        spawnParticles(state, fx, fy, CONFIG.colors.farmCropRipe, 4, 0.5, 1.3, 0.04, 0.08, 0.16, 0.32);
        if (allowAudio) {
          if (gained > 0) {
            spawnFloatingText(state, fx, fy - 0.35, `+${gained}f`, CONFIG.colors.floatingFood);
          }
          audio.harvest();
        }
      }
    }
    return;
  }

  // Fallback foraging near camp if all farms are gone.
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  v.wanderTimer -= dt;
  if (v.wanderTimer <= 0) {
    const a = Math.random() * Math.PI * 2;
    v.wanderX = center.x + Math.cos(a) * CONFIG.villager.idleWanderRadius;
    v.wanderY = center.y + Math.sin(a) * CONFIG.villager.idleWanderRadius;
    v.wanderTimer = 3.2;
  }
  const arrived = moveToward(state, v, v.wanderX, v.wanderY, dt, 0.85);
  if (arrived) {
    v.workTimer += dt;
    if (v.workTimer >= CONFIG.villager.forageInterval) {
      v.workTimer = 0;
      v.actionPulse = 1;
      const gained = addFood(state, CONFIG.villager.forageYield);
      if (allowAudio && gained > 0) {
        spawnFloatingText(state, v.x, v.y - 0.35, `+${gained}f`, CONFIG.colors.floatingFood);
      }
    }
  }
}

function updateMeditator(state: GameState, v: Villager, dt: number): void {
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  const seatRadius = 1.65;
  const tx = center.x + Math.cos(v.patrolAngle) * seatRadius;
  const ty = center.y + Math.sin(v.patrolAngle) * seatRadius;
  const arrived = moveToward(state, v, tx, ty, dt, 0.78);
  if (arrived) {
    v.facing = Math.atan2(center.y - v.y, center.x - v.x);
    if (advanceMeditation(v, dt, getMeditationBonus(state))) {
      spawnParticles(state, v.x, v.y, CONFIG.colors.floatingStone, 3, 0.4, 1.0, 0.04, 0.07, 0.25, 0.5);
    }
  }
}

function updateExplorer(state: GameState, v: Villager, dt: number, allowAudio: boolean): void {
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  const tx = center.x + Math.cos(v.patrolAngle) * CONFIG.cultivation.explore.radius;
  const ty = center.y + Math.sin(v.patrolAngle) * CONFIG.cultivation.explore.radius;
  const arrived = moveToward(state, v, tx, ty, dt, 1.05);
  if (arrived) {
    v.workTimer += dt;
    if (v.workTimer >= CONFIG.cultivation.explore.interval) {
      v.workTimer = 0;
      v.patrolAngle += 1.3 + Math.random() * 1.4;
      v.actionPulse = 1;
      resolveExpedition(state, v, allowAudio);
    }
  }
}

export function updateVillagers(state: GameState, dt: number, allowAudio = true): void {
  for (let i = state.villagers.length - 1; i >= 0; i--) {
    const v = state.villagers[i];
    if (!v) continue;
    if (v.hitFlash > 0) v.hitFlash = Math.max(0, v.hitFlash - dt);
    if (v.actionPulse > 0) v.actionPulse = Math.max(0, v.actionPulse - dt * 3.8);

    // Alchemy cultivators passively heal wounded allies and brew pills.
    updateAlchemyBehavior(state, v, dt, allowAudio);

    if (v.role === VillagerRole.MEDITATE) {
      updateMeditator(state, v, dt);
      continue;
    }

    if (v.role === VillagerRole.GUARD) {
      updateGuard(state, v, dt);
      continue;
    }

    if (state.phase === DayPhase.NIGHT) {
      updateWorkerAtNight(state, v, dt);
      continue;
    }

    if (v.role === VillagerRole.EXPLORE) {
      updateExplorer(state, v, dt, allowAudio);
    } else if (v.role === VillagerRole.WOODCUTTER) {
      updateWoodcutter(state, v, dt, allowAudio);
    } else {
      updateFarmer(state, v, dt, allowAudio);
    }
  }
}
