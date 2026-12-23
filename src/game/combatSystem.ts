import {audio} from './audio';
import {CONFIG} from './config';
import {rollZombieCoreDrop, rollZombieStoneDrop} from './cultivationSystem';
import {GameState, Particle, Zombie} from './types';

export function spawnParticles(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin: number,
  speedMax: number,
  sizeMin: number,
  sizeMax: number,
  lifeMin: number,
  lifeMax: number,
  gravity = 0,
): void {
  for (let i = 0; i < count; i++) {
    if (state.particles.length >= CONFIG.combat.maxParticles) {
      state.particles.shift();
    }
    const angle = Math.random() * Math.PI * 2;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    const maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
    const p: Particle = {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: sizeMin + Math.random() * (sizeMax - sizeMin),
      color,
      life: maxLife,
      maxLife,
      gravity,
    };
    state.particles.push(p);
  }
}

export function spawnFloatingText(state: GameState, x: number, y: number, text: string, color: string): void {
  if (state.floatingTexts.length >= CONFIG.combat.maxFloatingTexts) {
    state.floatingTexts.shift();
  }
  state.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: CONFIG.combat.floatingTextLife,
    maxLife: CONFIG.combat.floatingTextLife,
  });
}

export function addShake(state: GameState, amount: number): void {
  state.shakeMag = Math.max(state.shakeMag, amount);
}

export function fireArrow(
  state: GameState,
  fromX: number,
  fromY: number,
  target: Zombie,
  damage: number = CONFIG.villager.guardArrowDamage,
): void {
  const dx = target.x - fromX;
  const dy = target.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  const speed = CONFIG.villager.guardArrowSpeed;
  state.projectiles.push({
    id: state.nextId++,
    x: fromX,
    y: fromY,
    vx: (dx / len) * speed,
    vy: (dy / len) * speed,
    damage,
    life: CONFIG.combat.arrowMaxLife,
    angle: Math.atan2(dy, dx),
  });
  audio.arrow();
}

export function updateCombatEffects(state: GameState, dt: number): void {
  // Decay camera shake.
  if (state.shakeMag > 0) {
    state.shakeMag = Math.max(0, state.shakeMag - CONFIG.combat.shakeDecay * dt);
  }

  // Update arrows.
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;

    let hit = false;
    for (let j = state.zombies.length - 1; j >= 0; j--) {
      const z = state.zombies[j];
      const hitDist = z.radius + CONFIG.combat.arrowHitRadius;
      if (Math.hypot(z.x - p.x, z.y - p.y) <= hitDist) {
        z.hp -= p.damage;
        z.hitFlash = CONFIG.zombie.hitFlashDuration;
        hit = true;

        spawnParticles(state, z.x, z.y, CONFIG.colors.zombieShambler, 5, 0.9, 2.2, 0.05, 0.09, 0.16, 0.3);
        if (z.hp <= 0) {
          state.zombies.splice(j, 1);
          state.zombiesKilled += 1;
          const stones = rollZombieStoneDrop(z.kind);
          if (stones > 0) {
            state.spiritStones += stones;
            spawnFloatingText(state, z.x, z.y - 0.35, `+${stones} Stone`, CONFIG.colors.floatingStone);
          }
          const cores = rollZombieCoreDrop(z.kind);
          if (cores > 0) {
            state.demonCores += cores;
            spawnFloatingText(state, z.x, z.y - 0.65, `+${cores} Core`, CONFIG.colors.coreColor);
          }
          addShake(state, CONFIG.combat.shakeZombieKill);
          state.hitstopTimer = Math.max(state.hitstopTimer, CONFIG.combat.hitstopHeavy * 0.65);
          spawnParticles(state, z.x, z.y, CONFIG.colors.zombieWindup, 9, 1.1, 3.0, 0.06, 0.11, 0.24, 0.44);
          audio.zombieDie();
        } else {
          addShake(state, CONFIG.combat.shakeArrowHit);
          audio.hit();
        }
        break;
      }
    }

    if (hit || p.life <= 0) {
      state.projectiles.splice(i, 1);
    }
  }

  // Update particles.
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.gravity * dt;
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
    }
  }

  // Update floating texts.
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.life -= dt;
    if (ft.life <= 0) {
      state.floatingTexts.splice(i, 1);
    }
  }
}
