import {audio} from './audio';
import {countBuildingsOfType} from './buildingSystem';
import {spawnFloatingText, spawnParticles} from './combatSystem';
import {CONFIG} from './config';
import {
  BuildingType,
  CultivationPath,
  CultivationRealm,
  CultivationState,
  CultivatorHudInfo,
  GameState,
  ManualId,
  SpiritRoot,
  Villager,
  VillagerRole,
  ZombieKind,
} from './types';

export function rollSpiritRoot(): SpiritRoot | null {
  if (Math.random() >= CONFIG.cultivation.newVillagerRootChance) {
    return null;
  }
  const w = CONFIG.cultivation.rootWeights;
  const r = Math.random();
  if (r < w.mixed) return SpiritRoot.MIXED;
  if (r < w.mixed + w.dual) return SpiritRoot.DUAL;
  if (r < w.mixed + w.dual + w.single) return SpiritRoot.SINGLE;
  return SpiritRoot.HEAVENLY;
}

export function createCultivationState(root: SpiritRoot): CultivationState {
  return {
    root,
    realm: CultivationRealm.MORTAL,
    xp: 0,
    pulseTimer: 0,
    path: null,
    manual: null,
    healTimer: 0,
    pillTimer: 0,
  };
}

export function getNextRealm(realm: CultivationRealm): CultivationRealm | null {
  const order = CONFIG.cultivation.realmOrder;
  const idx = order.indexOf(realm);
  if (idx === -1 || idx >= order.length - 1) return null;
  return order[idx + 1] as CultivationRealm;
}

export function getDamageMult(villager: Villager): number {
  const cult = villager.cultivation;
  if (!cult) return 1;
  let mult = CONFIG.cultivation.realms[cult.realm].damageMult;
  if (cult.path) mult *= CONFIG.cultivation.paths[cult.path].damageMult;
  if (cult.manual) mult *= CONFIG.cultivation.manuals[cult.manual].damageMult;
  return mult;
}

export function getCombatDamage(villager: Villager): number {
  return Math.round(CONFIG.villager.guardArrowDamage * getDamageMult(villager));
}

export function getAttackCooldown(villager: Villager): number {
  const cult = villager.cultivation;
  let speedMult = 1;
  if (cult) {
    if (cult.path) speedMult *= CONFIG.cultivation.paths[cult.path].attackSpeedMult;
    if (cult.manual) speedMult *= CONFIG.cultivation.manuals[cult.manual].attackSpeedMult;
  }
  return CONFIG.villager.guardFireCooldown / Math.max(0.5, speedMult);
}

export function getDamageReduction(villager: Villager): number {
  const cult = villager.cultivation;
  if (!cult) return 0;
  let dr = 0;
  if (cult.path) dr += CONFIG.cultivation.paths[cult.path].damageReduction;
  if (cult.manual) dr += CONFIG.cultivation.manuals[cult.manual].damageReduction;
  return Math.min(CONFIG.cultivation.maxDamageReduction, dr);
}

export function getRealmMaxHp(villager: Villager): number {
  const cult = villager.cultivation;
  if (!cult) return CONFIG.villager.maxHp;
  let bonus = CONFIG.cultivation.realms[cult.realm].hpBonus;
  if (cult.path) bonus += CONFIG.cultivation.paths[cult.path].hpBonus;
  if (cult.manual) bonus += CONFIG.cultivation.manuals[cult.manual].hpBonus;
  return CONFIG.villager.maxHp + bonus;
}

function syncMaxHp(villager: Villager, healGain: boolean): void {
  const newMax = getRealmMaxHp(villager);
  const diff = newMax - villager.maxHp;
  villager.maxHp = newMax;
  if (healGain && diff > 0) {
    villager.hp = Math.min(newMax, villager.hp + diff);
  } else {
    villager.hp = Math.min(newMax, villager.hp);
  }
}

export function advanceMeditation(villager: Villager, dt: number, speedBonus = 0): boolean {
  const cult = villager.cultivation;
  if (!cult) return false;
  const spec = CONFIG.cultivation.realms[cult.realm];
  if (spec.xpRequired <= 0) return false;

  const mult = CONFIG.cultivation.rootSpeedMult[cult.root] * (1 + speedBonus);
  cult.xp = Math.min(spec.xpRequired, cult.xp + CONFIG.cultivation.meditateXpPerSec * mult * dt);
  cult.pulseTimer += dt;
  if (cult.pulseTimer >= CONFIG.cultivation.xpPulseInterval) {
    cult.pulseTimer = 0;
    return true;
  }
  return false;
}

export function canBreakthrough(state: GameState, villager: Villager): boolean {
  const cult = villager.cultivation;
  if (!cult) return false;
  const next = getNextRealm(cult.realm);
  if (!next) return false;
  const spec = CONFIG.cultivation.realms[cult.realm];
  return cult.xp >= spec.xpRequired && (state.breakthroughPills > 0 || state.spiritStones >= spec.stoneCost);
}

export function performBreakthrough(state: GameState, villagerId: number): Villager | null {
  const villager = state.villagers.find((v) => v.id === villagerId);
  if (!villager || !villager.cultivation) return null;
  if (!canBreakthrough(state, villager)) return null;

  const cult = villager.cultivation;
  const spec = CONFIG.cultivation.realms[cult.realm];
  const next = getNextRealm(cult.realm);
  if (!next) return null;

  if (state.breakthroughPills > 0) {
    state.breakthroughPills -= 1;
  } else {
    state.spiritStones -= spec.stoneCost;
  }
  cult.realm = next;
  cult.xp = 0;
  cult.pulseTimer = 0;

  syncMaxHp(villager, true);
  villager.hp = Math.min(villager.maxHp, villager.hp + 25);
  villager.actionPulse = 1.4;
  audio.dawn();
  return villager;
}

export function chooseCultivationPath(state: GameState, villagerId: number, path: CultivationPath): boolean {
  const villager = state.villagers.find((v) => v.id === villagerId);
  if (!villager || !villager.cultivation) return false;
  const cult = villager.cultivation;
  if (cult.realm === CultivationRealm.MORTAL || cult.path !== null) return false;
  cult.path = path;
  syncMaxHp(villager, true);
  villager.actionPulse = 1.2;
  audio.build();
  return true;
}

export function equipManual(state: GameState, villagerId: number, manualId: ManualId): boolean {
  if (countBuildingsOfType(state, BuildingType.SCRIPTURE_PAVILION) <= 0) return false;
  const villager = state.villagers.find((v) => v.id === villagerId);
  if (!villager || !villager.cultivation) return false;
  const cult = villager.cultivation;
  if (!cult.path || cult.manual !== null) return false;
  if (CONFIG.cultivation.manuals[manualId].path !== cult.path) return false;

  const idx = state.manuals.indexOf(manualId);
  if (idx === -1) return false;

  state.manuals.splice(idx, 1);
  cult.manual = manualId;
  syncMaxHp(villager, true);
  villager.actionPulse = 1.25;
  audio.repair();
  return true;
}

export function canBrewBreakthroughPill(state: GameState): boolean {
  if (countBuildingsOfType(state, BuildingType.ALCHEMY_ROOM) <= 0) return false;
  const cfg = CONFIG.buildings.alchemy_room;
  return state.spiritHerbs >= cfg.herbCost && state.demonCores >= cfg.coreCost;
}

export function brewBreakthroughPill(state: GameState): boolean {
  if (!canBrewBreakthroughPill(state)) return false;
  const cfg = CONFIG.buildings.alchemy_room;
  state.spiritHerbs -= cfg.herbCost;
  state.demonCores -= cfg.coreCost;
  state.breakthroughPills += 1;
  const room = state.buildings.find((b) => b.type === BuildingType.ALCHEMY_ROOM);
  if (room) {
    spawnParticles(state, room.tx + 0.5, room.ty + 0.5, CONFIG.colors.realmGoldenCore, 10, 0.7, 1.9, 0.05, 0.1, 0.25, 0.5);
    spawnFloatingText(state, room.tx + 0.5, room.ty + 0.1, '+1 B-Pill', CONFIG.colors.realmGoldenCore);
  }
  audio.harvest();
  return true;
}

export function updateAlchemyBehavior(state: GameState, villager: Villager, dt: number, allowFeedback: boolean): void {
  const cult = villager.cultivation;
  if (!cult || cult.path !== CultivationPath.ALCHEMY) return;

  const alchemyCfg = CONFIG.cultivation.paths.alchemy;
  const manualCfg = cult.manual ? CONFIG.cultivation.manuals[cult.manual] : null;
  const healMult = manualCfg ? manualCfg.healMult : 1;
  const pillSpeed = manualCfg ? manualCfg.pillSpeedMult : 1;

  // Periodically heal the most wounded nearby villager.
  cult.healTimer += dt;
  if (cult.healTimer >= alchemyCfg.healInterval) {
    let target: Villager | null = null;
    let lowestRatio = 1;
    for (const other of state.villagers) {
      if (other.hp >= other.maxHp) continue;
      if (Math.hypot(other.x - villager.x, other.y - villager.y) > alchemyCfg.healRange) continue;
      const ratio = other.hp / other.maxHp;
      if (ratio < lowestRatio) {
        lowestRatio = ratio;
        target = other;
      }
    }
    if (target) {
      cult.healTimer = 0;
      const amount = Math.round(alchemyCfg.healAmount * healMult);
      target.hp = Math.min(target.maxHp, target.hp + amount);
      villager.actionPulse = 1;
      if (allowFeedback) {
        spawnParticles(state, target.x, target.y, CONFIG.colors.pathAlchemy, 5, 0.5, 1.4, 0.04, 0.08, 0.2, 0.4);
        spawnFloatingText(state, target.x, target.y - 0.35, `+${amount} HP`, CONFIG.colors.pathAlchemy);
      }
    }
  }

  // Periodically brew a healing pill.
  cult.pillTimer += dt * pillSpeed;
  if (cult.pillTimer >= alchemyCfg.pillInterval) {
    cult.pillTimer = 0;
    state.pills += 1;
    if (allowFeedback) {
      spawnFloatingText(state, villager.x, villager.y - 0.45, '+1 Pill', CONFIG.colors.pillColor);
      audio.harvest();
    }
  }
}

export function useHealingPill(state: GameState): boolean {
  if (state.pills <= 0) return false;
  let target: Villager | null = null;
  let lowestRatio = 1;
  for (const v of state.villagers) {
    if (v.hp >= v.maxHp) continue;
    const ratio = v.hp / v.maxHp;
    if (ratio < lowestRatio) {
      lowestRatio = ratio;
      target = v;
    }
  }
  if (!target) return false;

  state.pills -= 1;
  const amount = CONFIG.cultivation.paths.alchemy.pillHealAmount;
  target.hp = Math.min(target.maxHp, target.hp + amount);
  target.actionPulse = 1.2;
  spawnParticles(state, target.x, target.y, CONFIG.colors.pillColor, 10, 0.6, 1.9, 0.05, 0.09, 0.25, 0.5);
  spawnFloatingText(state, target.x, target.y - 0.4, `+${amount} HP`, CONFIG.colors.pillColor);
  audio.harvest();
  return true;
}

export function toggleCultivatorMeditation(state: GameState, villagerId: number): boolean {
  const villager = state.villagers.find((v) => v.id === villagerId);
  if (!villager || !villager.cultivation) return false;

  villager.role = villager.role === VillagerRole.MEDITATE ? VillagerRole.GUARD : VillagerRole.MEDITATE;
  villager.workTimer = 0;
  villager.targetTreeId = null;
  villager.targetBuildingId = null;
  audio.click();
  return true;
}

export function rollZombieStoneDrop(kind: ZombieKind): number {
  const spec = CONFIG.cultivation.stoneDrops[kind];
  if (Math.random() > spec.chance) return 0;
  const span = spec.max - spec.min;
  return spec.min + Math.floor(Math.random() * (span + 1));
}

export function rollZombieCoreDrop(kind: ZombieKind): number {
  const spec = CONFIG.cultivation.coreDrops[kind];
  if (Math.random() > spec.chance) return 0;
  const span = spec.max - spec.min;
  return spec.min + Math.floor(Math.random() * (span + 1));
}

export function getCultivatorHudList(state: GameState): CultivatorHudInfo[] {
  const list: CultivatorHudInfo[] = [];
  for (const v of state.villagers) {
    if (!v.cultivation) continue;
    const cult = v.cultivation;
    const spec = CONFIG.cultivation.realms[cult.realm];
    list.push({
      id: v.id,
      root: cult.root,
      speedMult: CONFIG.cultivation.rootSpeedMult[cult.root],
      realm: cult.realm,
      path: cult.path,
      manual: cult.manual,
      needsPathChoice: cult.realm !== CultivationRealm.MORTAL && cult.path === null,
      xp: Math.floor(cult.xp),
      xpRequired: spec.xpRequired,
      stoneCost: spec.stoneCost,
      canBreakthrough: canBreakthrough(state, v),
      usesBreakthroughPill: state.breakthroughPills > 0,
      meditating: v.role === VillagerRole.MEDITATE,
      damageMult: Number(getDamageMult(v).toFixed(2)),
      maxHp: v.maxHp,
      damageReduction: Math.round(getDamageReduction(v) * 100),
    });
  }
  return list;
}
