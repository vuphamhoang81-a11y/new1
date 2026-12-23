import {CONFIG} from './config';
import {CameraTransform, screenToTile} from './renderSystem';
import {BuildingType, GameMode, GameState} from './types';

export interface InputCallbacks {
  onTileTap: (tx: number, ty: number) => void;
  onStartOrConfirm: () => void;
  onTogglePause: () => void;
  onCancelTool: () => void;
  onSelectTool: (tool: BuildingType | 'repair' | null) => void;
  onToggleMute: () => void;
  onStartNight: () => void;
}

export class InputSystem {
  private canvas: HTMLCanvasElement;
  private getState: () => GameState;
  private getTransform: () => CameraTransform;
  private callbacks: InputCallbacks;

  private activePointerId: number | null = null;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private movedBeyondDrag = false;

  constructor(
    canvas: HTMLCanvasElement,
    getState: () => GameState,
    getTransform: () => CameraTransform,
    callbacks: InputCallbacks,
  ) {
    this.canvas = canvas;
    this.getState = getState;
    this.getTransform = getTransform;
    this.callbacks = callbacks;
  }

  public attach(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, {passive: false});
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public detach(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.movedBeyondDrag = false;

    const rect = this.canvas.getBoundingClientRect();
    const state = this.getState();
    state.hoverTile = screenToTile(this.getTransform(), e.clientX - rect.left, e.clientY - rect.top);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    const state = this.getState();
    state.hoverTile = screenToTile(this.getTransform(), e.clientX - rect.left, e.clientY - rect.top);

    if (this.activePointerId !== e.pointerId || state.mode !== GameMode.PLAYING) return;

    const totalDist = Math.hypot(e.clientX - this.pointerStartX, e.clientY - this.pointerStartY);
    if (totalDist > CONFIG.input.dragThresholdPx) {
      this.movedBeyondDrag = true;
    }

    // Pan camera only when zoomed in and no build tool is active (so placing walls feels crisp).
    if (this.movedBeyondDrag && state.selectedTool === null && state.zoom > 1.02) {
      const transform = this.getTransform();
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      const maxPan = CONFIG.grid.size * CONFIG.grid.tileSize * 0.28;
      state.cameraX = Math.max(-maxPan, Math.min(maxPan, state.cameraX - dx / transform.scale));
      state.cameraY = Math.max(-maxPan, Math.min(maxPan, state.cameraY - dy / transform.scale));
    }

    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    this.activePointerId = null;

    const state = this.getState();
    if (state.mode !== GameMode.PLAYING) return;
    if (this.movedBeyondDrag) return;

    const rect = this.canvas.getBoundingClientRect();
    const tile = screenToTile(this.getTransform(), e.clientX - rect.left, e.clientY - rect.top);
    this.callbacks.onTileTap(tile.x, tile.y);
  };

  private handleWheel = (e: WheelEvent): void => {
    const state = this.getState();
    if (state.mode !== GameMode.PLAYING) return;
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    state.zoom = Math.max(
      CONFIG.input.minZoom,
      Math.min(CONFIG.input.maxZoom, state.zoom + dir * CONFIG.input.zoomStep),
    );
    if (state.zoom <= 1.02) {
      state.cameraX = 0;
      state.cameraY = 0;
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const state = this.getState();
    if (e.key === 'Enter' || e.key === ' ') {
      if (state.mode === GameMode.TITLE_MENU || state.mode === GameMode.GAME_OVER) {
        e.preventDefault();
        this.callbacks.onStartOrConfirm();
        return;
      }
    }

    if (e.key === 'Escape') {
      if (state.mode === GameMode.PLAYING && state.selectedTool !== null) {
        this.callbacks.onCancelTool();
      } else if (state.mode === GameMode.PLAYING || state.mode === GameMode.PAUSED) {
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (e.key.toLowerCase() === 'p') {
      if (state.mode === GameMode.PLAYING || state.mode === GameMode.PAUSED) {
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (e.key.toLowerCase() === 'm') {
      this.callbacks.onToggleMute();
      return;
    }

    if (state.mode !== GameMode.PLAYING) return;

    if (e.key === '1') this.callbacks.onSelectTool(BuildingType.HOUSE);
    else if (e.key === '2') this.callbacks.onSelectTool(BuildingType.FARM);
    else if (e.key === '3') this.callbacks.onSelectTool(BuildingType.STORAGE);
    else if (e.key === '4') this.callbacks.onSelectTool(BuildingType.WALL);
    else if (e.key === '5') this.callbacks.onSelectTool('repair');
    else if (e.key.toLowerCase() === 'n') this.callbacks.onStartNight();
  };
}
