import {CONFIG} from './config';
import {getLightingFactor} from './timeSystem';
import {
  Building,
  BuildingType,
  CultivationPath,
  CultivationRealm,
  DayPhase,
  GameMode,
  GameState,
  Tree,
  Villager,
  VillagerRole,
  Zombie,
  ZombieKind,
} from './types';
import {canPlaceBuilding, getBuildingAt, tileCenter} from './worldSystem';

export interface CameraTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  viewWidth: number;
  viewHeight: number;
}

export function computeCameraTransform(
  state: GameState,
  viewWidth: number,
  viewHeight: number,
): CameraTransform {
  const isMobile = viewWidth < CONFIG.input.mobileBreakpointPx;
  const topClear = state.mode === GameMode.PLAYING
    ? (isMobile ? CONFIG.input.hudTopClearanceMobile : CONFIG.input.hudTopClearanceDesktop)
    : 0;
  const bottomClear = state.mode === GameMode.PLAYING
    ? (isMobile ? CONFIG.input.hudBottomClearanceMobile : CONFIG.input.hudBottomClearanceDesktop)
    : 0;

  const availW = Math.max(120, viewWidth - CONFIG.input.fitPaddingPx * 2);
  const availH = Math.max(120, viewHeight - topClear - bottomClear - CONFIG.input.fitPaddingPx * 2);
  const worldPx = CONFIG.grid.size * CONFIG.grid.tileSize;
  const fitScale = Math.min(availW / worldPx, availH / worldPx);
  const scale = fitScale * state.zoom;

  const centerWorld = worldPx * 0.5;
  const shakeX = state.shakeMag > 0 ? (Math.random() - 0.5) * 2 * state.shakeMag : 0;
  const shakeY = state.shakeMag > 0 ? (Math.random() - 0.5) * 2 * state.shakeMag : 0;

  const screenCenterX = viewWidth * 0.5;
  const screenCenterY = topClear + (viewHeight - topClear - bottomClear) * 0.5;

  const offsetX = screenCenterX - (centerWorld + state.cameraX) * scale + shakeX;
  const offsetY = screenCenterY - (centerWorld + state.cameraY) * scale + shakeY;

  return {scale, offsetX, offsetY, viewWidth, viewHeight};
}

export function screenToTile(
  transform: CameraTransform,
  screenX: number,
  screenY: number,
): {x: number; y: number} {
  const worldX = (screenX - transform.offsetX) / transform.scale;
  const worldY = (screenY - transform.offsetY) / transform.scale;
  return {
    x: Math.floor(worldX / CONFIG.grid.tileSize),
    y: Math.floor(worldY / CONFIG.grid.tileSize),
  };
}

let lightCanvas: HTMLCanvasElement | null = null;
let lightCtx: CanvasRenderingContext2D | null = null;

function ensureLightCanvas(w: number, h: number): CanvasRenderingContext2D | null {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCtx = lightCanvas.getContext('2d');
  }
  const targetW = Math.max(1, Math.floor(w * 0.5));
  const targetH = Math.max(1, Math.floor(h * 0.5));
  if (lightCanvas.width !== targetW || lightCanvas.height !== targetH) {
    lightCanvas.width = targetW;
    lightCanvas.height = targetH;
  }
  return lightCtx;
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  viewWidth: number,
  viewHeight: number,
): CameraTransform {
  const cam = computeCameraTransform(state, viewWidth, viewHeight);
  const ts = CONFIG.grid.tileSize;
  const worldPx = CONFIG.grid.size * ts;

  // Seamless full-bleed forest floor outside playable grid.
  ctx.fillStyle = CONFIG.colors.grassOuter;
  ctx.fillRect(0, 0, viewWidth, viewHeight);

  ctx.save();
  ctx.translate(cam.offsetX, cam.offsetY);
  ctx.scale(cam.scale, cam.scale);

  // Subtle checkerboard meadow inside playable area.
  ctx.fillStyle = CONFIG.colors.grassBase;
  ctx.fillRect(0, 0, worldPx, worldPx);
  ctx.fillStyle = CONFIG.colors.grassAlt;
  for (let ty = 0; ty < CONFIG.grid.size; ty++) {
    for (let tx = 0; tx < CONFIG.grid.size; tx++) {
      if ((tx + ty) % 2 === 0) {
        ctx.fillRect(tx * ts, ty * ts, ts, ts);
      }
    }
  }

  // Dirt camp clearing around central campfire.
  const center = tileCenter(CONFIG.grid.centerTile, CONFIG.grid.centerTile);
  const cx = center.x * ts;
  const cy = center.y * ts;
  ctx.fillStyle = CONFIG.colors.dirtEdge;
  ctx.beginPath();
  ctx.arc(cx, cy, (CONFIG.grid.clearingRadius + 0.18) * ts, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CONFIG.colors.dirtClearing;
  ctx.beginPath();
  ctx.arc(cx, cy, (CONFIG.grid.clearingRadius - 0.08) * ts, 0, Math.PI * 2);
  ctx.fill();

  // Four subtle cardinal footpaths leading toward the clearing.
  ctx.fillStyle = CONFIG.colors.dirtClearing;
  ctx.fillRect(cx - ts * 0.48, 0, ts * 0.96, worldPx);
  ctx.fillRect(0, cy - ts * 0.48, worldPx, ts * 0.96);

  // Grass tufts and speckles for tactile ground texture.
  for (const tuft of state.grassTufts) {
    const gx = tuft.x * ts;
    const gy = tuft.y * ts;
    const d = Math.hypot(tuft.x - center.x, tuft.y - center.y);
    if (d < CONFIG.grid.clearingRadius - 0.3) {
      ctx.fillStyle = CONFIG.colors.dirtSpeck;
      ctx.beginPath();
      ctx.arc(gx, gy, tuft.size * ts * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = tuft.shade > 0.5 ? CONFIG.colors.treeLeafLight : CONFIG.colors.treeLeafDark;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(gx, gy, tuft.size * ts * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Optional subtle grid & build boundary during build mode.
  if (state.mode === GameMode.PLAYING && state.selectedTool !== null) {
    drawBuildGrid(ctx, state, worldPx, ts, cx, cy);
  }

  // Draw farms & spirit arrays under characters so villagers can stand on them.
  for (const b of state.buildings) {
    if (b.type === BuildingType.FARM) drawFarm(ctx, b, ts);
    else if (b.type === BuildingType.SPIRIT_ARRAY) drawSpiritArray(ctx, b, ts, state.elapsed);
  }

  // Draw central campfire hearth.
  drawCampfire(ctx, cx, cy, ts, state.elapsed);

  // Draw non-ground buildings.
  const wallSet = new Set<string>();
  for (const b of state.buildings) {
    if (b.type === BuildingType.WALL) wallSet.add(`${b.tx},${b.ty}`);
  }
  for (const b of state.buildings) {
    if (b.type === BuildingType.WALL) drawWall(ctx, b, ts, wallSet);
    else if (b.type === BuildingType.HOUSE) drawHouse(ctx, b, ts, state.phase === DayPhase.NIGHT);
    else if (b.type === BuildingType.STORAGE) drawStorage(ctx, b, ts);
    else if (b.type === BuildingType.ALCHEMY_ROOM) drawAlchemyRoom(ctx, b, ts, state.elapsed);
    else if (b.type === BuildingType.SCRIPTURE_PAVILION) drawScripturePavilion(ctx, b, ts);
  }

  // Draw tree stumps and active trees.
  for (const tree of state.trees) {
    drawTree(ctx, tree, ts, state.elapsed);
  }

  // Draw subtle guard range circle on night hover or low-opacity ring during night.
  if (state.phase === DayPhase.NIGHT) {
    ctx.strokeStyle = `rgba(147, 181, 198, ${CONFIG.render.guardSightArcAlpha})`;
    ctx.lineWidth = 1.5;
    for (const v of state.villagers) {
      if (v.role !== VillagerRole.GUARD) continue;
      ctx.beginPath();
      ctx.arc(v.x * ts, v.y * ts, CONFIG.villager.guardRange * ts, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Draw villagers.
  for (const v of state.villagers) {
    drawVillager(ctx, v, ts, state.elapsed);
  }

  // Draw zombies.
  for (const z of state.zombies) {
    drawZombie(ctx, z, ts);
  }

  // Draw arrows.
  ctx.strokeStyle = CONFIG.colors.arrow;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const p of state.projectiles) {
    const px = p.x * ts;
    const py = p.y * ts;
    const tail = 9;
    ctx.beginPath();
    ctx.moveTo(px - Math.cos(p.angle) * tail, py - Math.sin(p.angle) * tail);
    ctx.lineTo(px + Math.cos(p.angle) * 3, py + Math.sin(p.angle) * 3);
    ctx.stroke();
  }

  // Draw pooled particles.
  for (const pt of state.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x * ts, pt.y * ts, pt.size * ts, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Draw build ghost or repair highlight.
  if (state.mode === GameMode.PLAYING) {
    drawToolPreview(ctx, state, ts);
  }

  // Draw crisp perimeter border around playable grid.
  ctx.strokeStyle = 'rgba(20, 28, 16, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, worldPx, worldPx);

  ctx.restore();

  // Dynamic dusk & night lighting pass with warm campfire/house cutouts.
  const {nightAlpha, duskAlpha} = getLightingFactor(state);
  if (duskAlpha > 0.01) {
    ctx.fillStyle = CONFIG.colors.duskTint;
    ctx.globalAlpha = duskAlpha;
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    ctx.globalAlpha = 1;
  }

  if (nightAlpha > 0.01) {
    const lctx = ensureLightCanvas(viewWidth, viewHeight);
    if (lctx && lightCanvas) {
      const lw = lightCanvas.width;
      const lh = lightCanvas.height;
      const lxScale = lw / viewWidth;
      const lyScale = lh / viewHeight;

      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      lctx.fillStyle = `rgba(11, 18, 32, ${nightAlpha})`;
      lctx.fillRect(0, 0, lw, lh);

      lctx.globalCompositeOperation = 'destination-out';
      const flicker = 1 + Math.sin(state.elapsed * 9) * 0.04;
      const punchLight = (wx: number, wy: number, radiusTiles: number, strength = 1) => {
        const sx = (cam.offsetX + wx * ts * cam.scale) * lxScale;
        const sy = (cam.offsetY + wy * ts * cam.scale) * lyScale;
        const r = radiusTiles * ts * cam.scale * lxScale;
        const grad = lctx.createRadialGradient(sx, sy, r * 0.08, sx, sy, r);
        grad.addColorStop(0, `rgba(0,0,0,${strength})`);
        grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.55})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.arc(sx, sy, r, 0, Math.PI * 2);
        lctx.fill();
      };

      punchLight(center.x, center.y, CONFIG.render.campfireGlowRadiusNight * flicker, 0.96);
      for (const b of state.buildings) {
        if (b.type === BuildingType.HOUSE) {
          punchLight(b.tx + 0.5, b.ty + 0.5, CONFIG.render.houseGlowRadiusNight, 0.7);
        }
      }

      ctx.drawImage(lightCanvas, 0, 0, viewWidth, viewHeight);
    }

    // Re-draw glowing zombie eyes softly above the night tint for clear threat readability.
    ctx.save();
    ctx.translate(cam.offsetX, cam.offsetY);
    ctx.scale(cam.scale, cam.scale);
    for (const z of state.zombies) {
      const ex = z.x * ts + Math.cos(z.facing) * z.radius * ts * 0.45;
      const ey = z.y * ts + Math.sin(z.facing) * z.radius * ts * 0.45;
      ctx.fillStyle = z.windupProgress > 0.25 ? CONFIG.colors.zombieWindup : CONFIG.colors.zombieEye;
      ctx.globalAlpha = Math.min(1, nightAlpha * 1.45);
      ctx.beginPath();
      ctx.arc(ex, ey, z.kind === ZombieKind.BRUTE ? 3.2 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Draw floating feedback numbers crisp above lighting.
  ctx.save();
  ctx.translate(cam.offsetX, cam.offsetY);
  ctx.scale(cam.scale, cam.scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  for (const ft of state.floatingTexts) {
    const progress = 1 - ft.life / ft.maxLife;
    const alpha = Math.max(0, 1 - progress * progress);
    const fy = ft.y * ts - progress * CONFIG.combat.floatingTextRise;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(15, 20, 14, 0.72)';
    ctx.fillText(ft.text, ft.x * ts + 1, fy + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x * ts, fy);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  return cam;
}

function drawBuildGrid(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  worldPx: number,
  ts: number,
  cx: number,
  cy: number,
): void {
  ctx.strokeStyle = `rgba(243, 237, 224, ${CONFIG.render.gridLineAlphaBuild})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= CONFIG.grid.size; i++) {
    ctx.moveTo(i * ts, 0);
    ctx.lineTo(i * ts, worldPx);
    ctx.moveTo(0, i * ts);
    ctx.lineTo(worldPx, i * ts);
  }
  ctx.stroke();

  if (state.selectedTool !== 'repair') {
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(243, 237, 224, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, CONFIG.grid.maxCampBuildRadius * ts, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawToolPreview(ctx: CanvasRenderingContext2D, state: GameState, ts: number): void {
  const tool = state.selectedTool;
  if (!tool) return;

  if (tool === 'repair') {
    for (const b of state.buildings) {
      if (b.hp >= b.maxHp) continue;
      ctx.fillStyle = CONFIG.colors.repairHighlight;
      ctx.strokeStyle = CONFIG.colors.repairStroke;
      ctx.lineWidth = CONFIG.render.placementOutlineWidth;
      ctx.fillRect(b.tx * ts + 2, b.ty * ts + 2, ts - 4, ts - 4);
      ctx.strokeRect(b.tx * ts + 2, b.ty * ts + 2, ts - 4, ts - 4);
    }
    return;
  }

  if (!state.hoverTile) return;
  const {x: tx, y: ty} = state.hoverTile;
  const valid = canPlaceBuilding(state, tx, ty, tool);
  ctx.fillStyle = valid ? CONFIG.colors.ghostValid : CONFIG.colors.ghostInvalid;
  ctx.strokeStyle = valid ? CONFIG.colors.ghostValidStroke : CONFIG.colors.ghostInvalidStroke;
  ctx.lineWidth = CONFIG.render.placementOutlineWidth;
  ctx.fillRect(tx * ts + 2, ty * ts + 2, ts - 4, ts - 4);
  ctx.strokeRect(tx * ts + 2, ty * ts + 2, ts - 4, ts - 4);
}

function drawCampfire(ctx: CanvasRenderingContext2D, cx: number, cy: number, ts: number, elapsed: number): void {
  // Subtle stone ring.
  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.beginPath();
  ctx.arc(cx + 2, cy + 3, ts * 0.44, 0, Math.PI * 2);
  ctx.fill();

  const stones = 8;
  ctx.fillStyle = CONFIG.colors.campfireStone;
  for (let i = 0; i < stones; i++) {
    const a = (i / stones) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * ts * 0.34, cy + Math.sin(a) * ts * 0.34, ts * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crossed timber logs.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = CONFIG.colors.campfireWood;
  ctx.rotate(Math.PI * 0.25);
  ctx.fillRect(-ts * 0.28, -ts * 0.06, ts * 0.56, ts * 0.12);
  ctx.rotate(Math.PI * 0.5);
  ctx.fillRect(-ts * 0.28, -ts * 0.06, ts * 0.56, ts * 0.12);
  ctx.restore();

  // Animated geometric flame.
  const pulse = 1 + Math.sin(elapsed * 11) * 0.1 + Math.cos(elapsed * 7) * 0.06;
  ctx.fillStyle = CONFIG.colors.campfireOuter;
  ctx.beginPath();
  ctx.arc(cx, cy, ts * 0.21 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CONFIG.colors.campfireInner;
  ctx.beginPath();
  ctx.arc(cx, cy - 1, ts * 0.14 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CONFIG.colors.campfireCore;
  ctx.beginPath();
  ctx.arc(cx, cy - 2, ts * 0.07 * pulse, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx: CanvasRenderingContext2D, tree: Tree, ts: number, elapsed: number): void {
  const cx = (tree.tx + 0.5) * ts;
  const cy = (tree.ty + 0.5) * ts;

  if (tree.wood <= 0) {
    // Remaining stump until regrown.
    ctx.fillStyle = CONFIG.colors.shadow;
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 2, ts * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CONFIG.colors.treeTrunk;
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = CONFIG.colors.treeStump;
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 0.11, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  const ratio = Math.max(0.55, tree.wood / tree.maxWood);
  const r = ts * 0.41 * tree.scale * (0.72 + ratio * 0.28);
  const sway = Math.sin(elapsed * 1.4 + tree.swayOffset) * 1.8;

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.beginPath();
  ctx.arc(cx + CONFIG.render.shadowOffsetX, cy + CONFIG.render.shadowOffsetY, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CONFIG.colors.treeTrunk;
  ctx.beginPath();
  ctx.arc(cx, cy, ts * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CONFIG.colors.treeLeafDark;
  ctx.beginPath();
  ctx.arc(cx + sway * 0.5, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CONFIG.colors.treeLeafMid;
  ctx.beginPath();
  ctx.arc(cx + sway * 0.8 - r * 0.12, cy - r * 0.1, r * 0.82, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CONFIG.colors.treeLeafLight;
  ctx.beginPath();
  ctx.arc(cx + sway - r * 0.22, cy - r * 0.2, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
}

function drawHealthBar(ctx: CanvasRenderingContext2D, cx: number, topY: number, width: number, hp: number, maxHp: number): void {
  const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  const h = CONFIG.render.healthBarHeight;
  const x = cx - width * 0.5;
  ctx.fillStyle = CONFIG.colors.hpBg;
  ctx.fillRect(x, topY, width, h);
  ctx.fillStyle = ratio > 0.55 ? CONFIG.colors.hpGood : ratio > 0.28 ? CONFIG.colors.hpWarn : CONFIG.colors.hpLow;
  ctx.fillRect(x + 0.5, topY + 0.5, Math.max(0, (width - 1) * ratio), h - 1);
}

function drawHouse(ctx: CanvasRenderingContext2D, b: Building, ts: number, isNight: boolean): void {
  const x = b.tx * ts;
  const y = b.ty * ts;
  const pad = ts * 0.08;
  const w = ts - pad * 2;
  const h = ts - pad * 2;

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.fillRect(x + pad + CONFIG.render.shadowOffsetX, y + pad + CONFIG.render.shadowOffsetY, w, h);

  // Timber base walls.
  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : CONFIG.colors.houseWall;
  ctx.fillRect(x + pad, y + pad, w, h);

  // Pitched roof slopes.
  ctx.fillStyle = b.hitFlash > 0 ? '#f7d9d0' : CONFIG.colors.houseRoof;
  ctx.fillRect(x + pad - 2, y + pad - 2, w + 4, h * 0.54);
  ctx.fillStyle = b.hitFlash > 0 ? '#e8bdb0' : CONFIG.colors.houseRoofShade;
  ctx.fillRect(x + pad - 2, y + pad + h * 0.48, w + 4, h * 0.52);

  // Roof ridge beam & chimney.
  ctx.fillStyle = CONFIG.colors.houseTrim;
  ctx.fillRect(x + pad - 2, y + ts * 0.46, w + 4, 3);
  ctx.fillStyle = CONFIG.colors.campfireStone;
  ctx.fillRect(x + ts * 0.64, y + ts * 0.16, ts * 0.18, ts * 0.18);

  // Glowing cottage window at night.
  if (isNight) {
    ctx.fillStyle = CONFIG.colors.houseWindowLit;
    ctx.fillRect(x + ts * 0.24, y + ts * 0.66, ts * 0.2, ts * 0.14);
  }

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, x + ts * 0.5, y - 4, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawStorage(ctx: CanvasRenderingContext2D, b: Building, ts: number): void {
  const x = b.tx * ts;
  const y = b.ty * ts;
  const pad = ts * 0.08;
  const w = ts - pad * 2;
  const h = ts - pad * 2;

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.fillRect(x + pad + CONFIG.render.shadowOffsetX, y + pad + CONFIG.render.shadowOffsetY, w, h);

  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : CONFIG.colors.storageWall;
  ctx.fillRect(x + pad, y + pad, w, h);

  ctx.fillStyle = b.hitFlash > 0 ? '#dde6ec' : CONFIG.colors.storageRoof;
  ctx.fillRect(x + pad - 1, y + pad - 1, w + 2, h * 0.55);
  ctx.fillStyle = b.hitFlash > 0 ? '#c3ced6' : CONFIG.colors.storageRoofShade;
  ctx.fillRect(x + pad - 1, y + pad + h * 0.48, w + 2, h * 0.48);

  // Wooden crates hint.
  ctx.fillStyle = CONFIG.colors.storageCrate;
  ctx.fillRect(x + ts * 0.18, y + ts * 0.64, ts * 0.22, ts * 0.22);
  ctx.fillRect(x + ts * 0.44, y + ts * 0.69, ts * 0.19, ts * 0.18);

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, x + ts * 0.5, y - 4, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawFarm(ctx: CanvasRenderingContext2D, b: Building, ts: number): void {
  const x = b.tx * ts;
  const y = b.ty * ts;
  const pad = ts * 0.08;
  const w = ts - pad * 2;
  const h = ts - pad * 2;

  ctx.fillStyle = CONFIG.colors.farmSoil;
  ctx.fillRect(x + pad, y + pad, w, h);

  ctx.strokeStyle = CONFIG.colors.farmFence;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + pad, y + pad, w, h);

  // Furrows & sprouting crops scaled by growth.
  const rows = 3;
  const ripe = b.growth >= 0.72;
  for (let r = 0; r < rows; r++) {
    const ry = y + pad + ((r + 0.5) / rows) * h;
    ctx.fillStyle = CONFIG.colors.farmFurrow;
    ctx.fillRect(x + pad + 3, ry - 2, w - 6, 4);
    ctx.fillStyle = ripe ? CONFIG.colors.farmCropRipe : CONFIG.colors.farmCropYoung;
    const dotSize = 2.2 + b.growth * 3.1;
    for (let c = 0; c < 4; c++) {
      const rx = x + pad + ((c + 0.5) / 4) * w;
      ctx.beginPath();
      ctx.arc(rx, ry, dotSize, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, x + ts * 0.5, y - 4, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawSpiritArray(ctx: CanvasRenderingContext2D, b: Building, ts: number, elapsed: number): void {
  const cx = (b.tx + 0.5) * ts;
  const cy = (b.ty + 0.5) * ts;
  const r = ts * 0.42;

  ctx.fillStyle = CONFIG.colors.spiritArrayBase;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  const pulse = 0.65 + Math.sin(elapsed * 3.2 + b.id) * 0.25;
  ctx.strokeStyle = CONFIG.colors.spiritArrayGlow;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(elapsed * 0.55 + b.id);
  const d = r * 0.54;
  ctx.strokeRect(-d * 0.7, -d * 0.7, d * 1.4, d * 1.4);
  ctx.restore();
  ctx.globalAlpha = 1;

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, cx, b.ty * ts - 4, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawAlchemyRoom(ctx: CanvasRenderingContext2D, b: Building, ts: number, elapsed: number): void {
  const x = b.tx * ts;
  const y = b.ty * ts;
  const pad = ts * 0.08;
  const w = ts - pad * 2;
  const h = ts - pad * 2;
  const cx = x + ts * 0.5;
  const cy = y + ts * 0.5;

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.fillRect(x + pad + CONFIG.render.shadowOffsetX, y + pad + CONFIG.render.shadowOffsetY, w, h);

  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : CONFIG.colors.alchemyWall;
  ctx.fillRect(x + pad, y + pad, w, h);

  ctx.fillStyle = b.hitFlash > 0 ? '#dff5eb' : CONFIG.colors.alchemyRoof;
  ctx.fillRect(x + pad - 1, y + pad - 1, w + 2, h * 0.55);
  ctx.fillStyle = CONFIG.colors.pillColor;
  ctx.globalAlpha = 0.75 + Math.sin(elapsed * 4 + b.id) * 0.2;
  ctx.beginPath();
  ctx.arc(cx, cy + ts * 0.14, ts * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, cx, y - 4, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawScripturePavilion(ctx: CanvasRenderingContext2D, b: Building, ts: number): void {
  const x = b.tx * ts;
  const y = b.ty * ts;
  const pad = ts * 0.08;
  const w = ts - pad * 2;
  const h = ts - pad * 2;

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.fillRect(x + pad + CONFIG.render.shadowOffsetX, y + pad + CONFIG.render.shadowOffsetY, w, h);

  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : CONFIG.colors.pavilionWall;
  ctx.fillRect(x + pad, y + pad, w, h);

  ctx.fillStyle = b.hitFlash > 0 ? '#ece8fa' : CONFIG.colors.pavilionRoof;
  ctx.fillRect(x + pad - 2, y + pad - 2, w + 4, h * 0.62);
  ctx.fillStyle = CONFIG.colors.pavilionTrim;
  ctx.fillRect(x + pad + 3, y + pad + 4, w - 6, 3);
  ctx.fillRect(x + ts * 0.34, y + ts * 0.66, ts * 0.32, ts * 0.12);

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, x + ts * 0.5, y - 4, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawWall(ctx: CanvasRenderingContext2D, b: Building, ts: number, wallSet: Set<string>): void {
  const x = b.tx * ts;
  const y = b.ty * ts;
  const cx = x + ts * 0.5;
  const cy = y + ts * 0.5;
  const rail = ts * 0.34;

  const n = wallSet.has(`${b.tx},${b.ty - 1}`);
  const s = wallSet.has(`${b.tx},${b.ty + 1}`);
  const w = wallSet.has(`${b.tx - 1},${b.ty}`);
  const e = wallSet.has(`${b.tx + 1},${b.ty}`);

  // Shadow.
  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.fillRect(cx - rail * 0.65 + 3, cy - rail * 0.65 + 4, rail * 1.3, rail * 1.3);

  // Connected timber palisade bars.
  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : CONFIG.colors.wallWood;
  if (n) ctx.fillRect(cx - rail * 0.5, y, rail, ts * 0.5);
  if (s) ctx.fillRect(cx - rail * 0.5, cy, rail, ts * 0.5);
  if (w) ctx.fillRect(x, cy - rail * 0.5, ts * 0.5, rail);
  if (e) ctx.fillRect(cx, cy - rail * 0.5, ts * 0.5, rail);

  // Center post cap.
  ctx.fillStyle = b.hitFlash > 0 ? '#f7e5d5' : CONFIG.colors.wallPost;
  ctx.fillRect(cx - rail * 0.72, cy - rail * 0.72, rail * 1.44, rail * 1.44);
  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : CONFIG.colors.wallCap;
  ctx.fillRect(cx - rail * 0.5, cy - rail * 0.5, rail, rail);

  // Visible crack lines when below 60% HP.
  if (b.hp < b.maxHp * 0.65) {
    ctx.strokeStyle = CONFIG.colors.wallCrack;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 5);
    ctx.lineTo(cx + 1, cy + 1);
    ctx.lineTo(cx + 6, cy - 2);
    ctx.stroke();
  }

  if (b.hp < b.maxHp) {
    drawHealthBar(ctx, cx, y - 3, ts * CONFIG.render.healthBarWidthRatio, b.hp, b.maxHp);
  }
}

function drawVillager(ctx: CanvasRenderingContext2D, v: Villager, ts: number, elapsed: number): void {
  const vx = v.x * ts;
  const vy = v.y * ts;
  const r = CONFIG.villager.radius * ts;
  const bob = v.role === VillagerRole.MEDITATE ? Math.sin(elapsed * 2.2 + v.id) * 1.1 : Math.sin(v.stepPhase) * 1.4;
  const pulse = 1 + v.actionPulse * 0.2;

  // Cultivation realm & path aura ring.
  if (v.cultivation) {
    const realm = v.cultivation.realm;
    const path = v.cultivation.path;
    const auraColor =
      path === CultivationPath.SWORD
        ? CONFIG.colors.pathSword
        : path === CultivationPath.BODY
          ? CONFIG.colors.pathBody
          : path === CultivationPath.ALCHEMY
            ? CONFIG.colors.pathAlchemy
            : realm === CultivationRealm.GOLDEN_CORE
              ? CONFIG.colors.realmGoldenCore
              : realm === CultivationRealm.FOUNDATION
                ? CONFIG.colors.realmFoundation
                : realm === CultivationRealm.QI_REFINING
                  ? CONFIG.colors.realmQi
                  : CONFIG.colors.floatingStone;

    if (v.role === VillagerRole.MEDITATE) {
      const ringR = r * (1.55 + Math.sin(elapsed * 3.5 + v.id) * 0.18);
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(vx, vy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = auraColor;
      ctx.beginPath();
      ctx.arc(vx, vy, r * 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (realm !== CultivationRealm.MORTAL) {
      ctx.strokeStyle = auraColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(vx, vy, r * 1.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.beginPath();
  ctx.arc(vx + 2, vy + 3, r * 0.95, 0, Math.PI * 2);
  ctx.fill();

  const bodyColor =
    v.hitFlash > 0
      ? '#ffffff'
      : v.role === VillagerRole.MEDITATE
        ? CONFIG.colors.floatingStone
        : v.role === VillagerRole.EXPLORE
          ? CONFIG.colors.villagerExplorer
          : v.role === VillagerRole.WOODCUTTER
            ? CONFIG.colors.villagerWoodcutter
            : v.role === VillagerRole.FARMER
              ? CONFIG.colors.villagerFarmer
              : CONFIG.colors.villagerGuard;

  ctx.save();
  ctx.translate(vx, vy + bob);
  ctx.rotate(v.facing);
  ctx.scale(pulse, pulse);

  // Role tunic / shoulders.
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.88, r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();

  // Simple geometric tool silhouette.
  if (v.role === VillagerRole.GUARD) {
    ctx.strokeStyle = CONFIG.colors.villagerGuardShield;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(r * 0.65, 0, r * 0.62, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
  } else if (v.role === VillagerRole.WOODCUTTER) {
    ctx.fillStyle = CONFIG.colors.wallCap;
    ctx.fillRect(r * 0.25, r * 0.55, r * 0.9, 2.5);
    ctx.fillStyle = '#c8ced2';
    ctx.fillRect(r * 0.95, r * 0.35, 4, 6);
  } else if (v.role === VillagerRole.FARMER) {
    ctx.fillStyle = CONFIG.colors.farmCropRipe;
    ctx.fillRect(r * 0.3, r * 0.52, r * 0.9, 2.4);
  }

  // Head.
  ctx.fillStyle = v.hitFlash > 0 ? '#ffe5d9' : CONFIG.colors.villagerSkin;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (v.hp < v.maxHp) {
    drawHealthBar(ctx, vx, vy - r * 1.75, ts * 0.64, v.hp, v.maxHp);
  }
}

function drawZombie(ctx: CanvasRenderingContext2D, z: Zombie, ts: number): void {
  const zx = z.x * ts;
  const zy = z.y * ts;
  const r = z.radius * ts;
  const bob = Math.sin(z.stepPhase) * 1.6;
  const lunge = z.windupProgress > 0 ? Math.sin(z.windupProgress * Math.PI) * 3.5 : 0;

  ctx.fillStyle = CONFIG.colors.shadow;
  ctx.beginPath();
  ctx.arc(zx + 2, zy + 3, r, 0, Math.PI * 2);
  ctx.fill();

  const bodyColor =
    z.hitFlash > 0
      ? '#ffffff'
      : z.windupProgress > 0.45
        ? CONFIG.colors.zombieWindup
        : z.kind === ZombieKind.BRUTE
          ? CONFIG.colors.zombieBrute
          : z.kind === ZombieKind.RUNNER
            ? CONFIG.colors.zombieRunner
            : CONFIG.colors.zombieShambler;

  ctx.save();
  ctx.translate(zx + Math.cos(z.facing) * lunge, zy + Math.sin(z.facing) * lunge + bob);
  ctx.rotate(z.facing);

  // Outstretched zombie arms.
  ctx.fillStyle = bodyColor;
  ctx.fillRect(r * 0.25, -r * 0.85, r * 0.85, r * 0.34);
  ctx.fillRect(r * 0.25, r * 0.51, r * 0.85, r * 0.34);

  // Torso/head.
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Simple face/eye dot.
  ctx.fillStyle = z.windupProgress > 0.25 ? '#ffe79a' : CONFIG.colors.zombieEye;
  ctx.beginPath();
  ctx.arc(r * 0.48, -r * 0.25, 2, 0, Math.PI * 2);
  ctx.arc(r * 0.48, r * 0.25, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (z.hp < z.maxHp) {
    drawHealthBar(ctx, zx, zy - r * 1.65, r * 2.2, z.hp, z.maxHp);
  }
}

export function canSmartRepairAtTile(state: GameState, tx: number, ty: number): boolean {
  const b = getBuildingAt(state, tx, ty);
  return Boolean(b && b.hp < b.maxHp);
}
