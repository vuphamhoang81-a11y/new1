import {audio} from './audio';
import {getManualCap} from './buildingSystem';
import {addShake, spawnFloatingText, spawnParticles} from './combatSystem';
import {CONFIG} from './config';
import {getDamageReduction} from './cultivationSystem';
import {GameState, ManualId, Villager} from './types';

const ALL_MANUALS: ManualId[] = [
  ManualId.GALE_BLADE,
  ManualId.HEAVEN_CLEAVE,
  ManualId.IRON_SKIN,
  ManualId.TITAN_FRAME,
  ManualId.MENDING_MIST,
  ManualId.SPIRIT_BREW,
];

const MANUAL_SHORT_NAMES: Record<ManualId, string> = {
  [ManualId.GALE_BLADE]: 'Gale Blade',
  [ManualId.HEAVEN_CLEAVE]: 'Heaven Cleave',
  [ManualId.IRON_SKIN]: 'Iron Skin',
  [ManualId.TITAN_FRAME]: 'Titan Frame',
  [ManualId.MENDING_MIST]: 'Mending Mist',
  [ManualId.SPIRIT_BREW]: 'Spirit Brew',
};

export function resolveExpedition(state: GameState, villager: Villager, allowFeedback: boolean): void {
  const cfg = CONFIG.cultivation.explore;

  // Risk of injury while exploring the wilds.
  if (Math.random() < cfg.injuryChance) {
    const rawDmg = cfg.injuryDamage;
    const dmg = Math.max(1, Math.round(rawDmg * (1 - getDamageReduction(villager))));
    villager.hp -= dmg;
    villager.hitFlash = CONFIG.villager.hitFlashDuration;
    if (allowFeedback) {
      addShake(state, CONFIG.combat.shakeVillagerHit * 0.6);
      spawnParticles(state, villager.x, villager.y, CONFIG.colors.floatingDamage, 5, 0.7, 1.8, 0.05, 0.09, 0.18, 0.34);
      spawnFloatingText(state, villager.x, villager.y - 0.35, `-${dmg}`, CONFIG.colors.floatingDamage);
      audio.villagerHurt();
    }
    if (villager.hp <= 0) {
      const idx = state.villagers.findIndex((v) => v.id === villager.id);
      if (idx !== -1) state.villagers.splice(idx, 1);
      return;
    }
  }

  // Chance to gather spirit herbs.
  if (Math.random() < cfg.herbChance) {
    const span = cfg.herbMax - cfg.herbMin;
    const amount = cfg.herbMin + Math.floor(Math.random() * (span + 1));
    state.spiritHerbs += amount;
    if (allowFeedback) {
      spawnParticles(state, villager.x, villager.y, CONFIG.colors.herbColor, 5, 0.5, 1.4, 0.04, 0.08, 0.2, 0.38);
      spawnFloatingText(state, villager.x, villager.y - 0.25, `+${amount} Herb`, CONFIG.colors.herbColor);
    }
  }

  // Chance to recover a cultivation manual if storage cap allows.
  if (Math.random() < cfg.manualChance) {
    if (state.manuals.length < getManualCap(state)) {
      const manual = ALL_MANUALS[Math.floor(Math.random() * ALL_MANUALS.length)];
      state.manuals.push(manual);
      if (allowFeedback) {
        spawnParticles(state, villager.x, villager.y, CONFIG.colors.villagerExplorer, 8, 0.7, 2.0, 0.05, 0.1, 0.24, 0.48);
        spawnFloatingText(state, villager.x, villager.y - 0.55, `+${MANUAL_SHORT_NAMES[manual]}`, CONFIG.colors.realmFoundation);
        audio.harvest();
      }
    } else if (allowFeedback) {
      spawnFloatingText(state, villager.x, villager.y - 0.55, 'Manual full', CONFIG.colors.floatingInfo);
    }
  }
}
