/** Something to do to a tile. */
export interface TileAction {
  tile: Tile;
  /** Whether this is the first of a press, as opposed to holding on. */
  isNewPress: boolean;
}

/** A finger waits this long before its first action, in case it is the start of a pinch. */
const PINCH_GRACE = 80;

interface Point {
  x: number;
  y: number;
}

export interface Tile {
  x: number;
  y: number;
}

/**
 * Turns clicks, taps and holds on the game into actions (hitting or placing a block)
 * on tiles. Ones on the on-screen buttons never get here, and two fingers are a pinch
 * (see CameraZoom), not an action.
 *
 * The first action of a press goes to the tile that was touched, even if the camera
 * (which follows the player) has moved since. After that, holding acts on whatever is
 * under the pointer at that moment, so the target changes as either of them moves.
 */
export class TileInput {
  private readonly canvas: HTMLCanvasElement;
  private readonly tileAt: (canvasX: number, canvasY: number) => Tile;
  private readonly pointers = new Set<number>();
  private readonly listeners = new AbortController();
  private held?: {
    id: number;
    point: Point;
    /** Tile that was under the pointer when it was pressed. */
    pressedTile: Tile;
    /** Time left until the next action, in ms. */
    wait: number;
    /** Whether any action was requested yet; if not, releasing counts as a tap. */
    requested: boolean;
  };
  /** Target of a tap that was released before its first action was due. */
  private tap?: Tile;

  constructor(canvas: HTMLCanvasElement, tileAt: (canvasX: number, canvasY: number) => Tile) {
    this.canvas = canvas;
    this.tileAt = tileAt;
    const { signal } = this.listeners;
    canvas.addEventListener('pointerdown', (e) => this.press(e), { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('pointermove', (e) => this.move(e), { signal });
    window.addEventListener('pointerup', (e) => this.release(e, true), { signal });
    window.addEventListener('pointercancel', (e) => this.release(e, false), { signal });
    window.addEventListener(
      'blur',
      () => {
        this.pointers.clear();
        this.held = undefined;
      },
      { signal },
    );
  }

  /**
   * Call once per frame, with its duration in ms. Returns the tile to act on, if an action is due. While holding, it
   * stays due until `confirm` is called, so the next suitable tile to come under the pointer
   * and in range is acted on right away.
   */
  poll(delta: number): TileAction | undefined {
    if (this.tap) {
      const { tap } = this;
      this.tap = undefined;
      return { tile: tap, isNewPress: true };
    }
    const { held } = this;
    if (!held) return undefined;
    held.wait -= delta;
    if (held.wait > 0) return undefined;
    if (!held.requested) {
      held.requested = true;
      return { tile: held.pressedTile, isNewPress: true };
    }
    return { tile: this.tileAt(held.point.x, held.point.y), isNewPress: false };
  }

  /** Call when the polled action was done. While holding, the next is due after `delay` ms. */
  confirm(delay: number): void {
    if (this.held) this.held.wait = delay;
  }

  /** Ends the current press; the pointer has to be pressed again to do anything. */
  cancel(): void {
    this.held = undefined;
    this.tap = undefined;
  }

  destroy(): void {
    this.listeners.abort();
  }

  private press(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.pointers.add(event.pointerId);
    if (this.pointers.size > 1) {
      this.held = undefined;
      return;
    }
    const point = this.toCanvas(event);
    this.held = {
      id: event.pointerId,
      point,
      pressedTile: this.tileAt(point.x, point.y),
      wait: event.pointerType === 'touch' ? PINCH_GRACE : 0,
      requested: false,
    };
  }

  private move(event: PointerEvent): void {
    if (this.held?.id === event.pointerId) this.held.point = this.toCanvas(event);
  }

  private release(event: PointerEvent, completed: boolean): void {
    this.pointers.delete(event.pointerId);
    if (this.held?.id !== event.pointerId) return;
    if (completed && !this.held.requested) this.tap = this.held.pressedTile;
    this.held = undefined;
  }

  private toCanvas(event: PointerEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * this.canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * this.canvas.height) / rect.height,
    };
  }
}
