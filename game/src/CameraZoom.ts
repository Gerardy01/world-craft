import type Phaser from 'phaser';
import { MAX_VIEW_TILES_LONG, MAX_VIEW_TILES_SHORT, TILE_SIZE } from './config';

const DEFAULT_ZOOM = 1;
const MAX_ZOOM = 3;
const STEP = 1.25;

/**
 * Camera zoom by pinch, mouse wheel or the + / - keys. Zooming out stops at the
 * maximum view from the config, unless that is lifted, and never shows space outside the world.
 */
export class CameraZoom {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly worldWidth: number;
  private readonly worldHeight: number;
  private limited = true;
  private readonly scale: Phaser.Scale.ScaleManager;
  /** Fingers on the game itself; ones on the on-screen buttons never get here. */
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private readonly listeners = new AbortController();

  constructor(scene: Phaser.Scene, worldWidth: number, worldHeight: number) {
    this.camera = scene.cameras.main;
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.scale = scene.scale;

    this.set(DEFAULT_ZOOM);
    this.scale.on('resize', this.refresh, this);

    const { canvas } = scene.game;
    const { signal } = this.listeners;
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (e.deltaY !== 0) this.set(this.camera.zoom * Math.exp(-clamp(e.deltaY, -100, 100) / 500));
      },
      { signal, passive: false },
    );
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      },
      { signal },
    );
    window.addEventListener('pointermove', (e) => this.moveFinger(e), { signal });
    window.addEventListener('pointerup', (e) => this.fingers.delete(e.pointerId), { signal });
    window.addEventListener('pointercancel', (e) => this.fingers.delete(e.pointerId), { signal });
    window.addEventListener('blur', () => this.fingers.clear(), { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === '+' || e.key === '=') this.set(this.camera.zoom * STEP);
        else if (e.key === '-') this.set(this.camera.zoom / STEP);
      },
      { signal },
    );
  }

  /** Whether the maximum view from the config counts. */
  setLimited(limited: boolean): void {
    this.limited = limited;
    this.refresh();
  }

  destroy(): void {
    this.listeners.abort();
    this.scale.off('resize', this.refresh, this);
  }

  private set(zoom: number): void {
    const { width, height } = this.scale;
    const limit = Math.max(
      Math.max(width, height) / (MAX_VIEW_TILES_LONG * TILE_SIZE),
      Math.min(width, height) / (MAX_VIEW_TILES_SHORT * TILE_SIZE),
    );
    const min = Math.max(this.limited ? limit : 0, width / this.worldWidth, height / this.worldHeight);
    this.camera.setZoom(clamp(zoom, min, Math.max(min, MAX_ZOOM)));
  }

  /** Re-applies the limits after the screen changed size. */
  private refresh(): void {
    // Phaser only does this for a camera that still has the size from just before.
    this.camera.setSize(this.scale.width, this.scale.height);
    this.set(this.camera.zoom);
  }

  private moveFinger(event: PointerEvent): void {
    const finger = this.fingers.get(event.pointerId);
    if (!finger) return;

    const before = this.fingerDistance();
    finger.x = event.clientX;
    finger.y = event.clientY;
    const after = this.fingerDistance();
    if (before && after) this.set((this.camera.zoom * after) / before);
  }

  /** Distance between the two fingers of a pinch, or undefined if not pinching. */
  private fingerDistance(): number | undefined {
    if (this.fingers.size !== 2) return undefined;
    const [a, b] = [...this.fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
