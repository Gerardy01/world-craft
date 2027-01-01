import './panelSlider.css';

/** A finger that moved less than this is a tap, in px. */
const DRAG_THRESHOLD = 6;
/** Flicking faster than this opens or closes the panel however far it was dragged, in px/ms. */
const FLICK_SPEED = 0.3;
/** That speed is measured over this long before letting go, in ms. */
const FLICK_TIME = 100;

/** How far a panel is open: only the handle, a bit, or all the way. */
export const enum Level {
  Hidden,
  Small,
  Open,
}

interface SliderOptions {
  /** The panel, which gets the class `put-away` while hidden. */
  root: HTMLElement;
  /** What to tap, or to drag the panel by. */
  handle: HTMLButtonElement;
  /** Gets the style `--<name>-rise`: how much larger the panel is than when it is small, in px. Negative if smaller. */
  name: 'inventory' | 'chat';
  /** Which way the panel opens. */
  opens: 'up' | 'down';
  parent: HTMLElement;
  /** Whether the panel can also be dragged by this part of it. */
  mayDrag: (target: Node) => boolean;
  /** Called with every change of the level, and when `setRange` may have changed how much there is to see. */
  onLevel: (level: Level) => void;
}

interface Drag {
  pointerId: number;
  startY: number;
  startRise: number;
  moved: boolean;
  /** Where the finger has been, oldest first. */
  recent: { y: number; time: number }[];
}

/** Lets a panel at the edge of the screen slide open and closed, by dragging it or tapping its handle. */
export class PanelSlider {
  private readonly options: SliderOptions;
  private readonly listeners = new AbortController();
  private currentLevel = Level.Small;
  private rise = 0;
  private minRise = 0;
  private maxRise = 0;
  private drag?: Drag;
  /** Whether the last press on the panel was a drag, not a tap. */
  private dragged = false;

  constructor(options: SliderOptions) {
    this.options = options;
    this.listen();
  }

  get level(): Level {
    return this.currentLevel;
  }

  /** How much smaller the panel is while hidden, and larger while open, than when it is small. In px. */
  setRange(smaller: number, larger: number): void {
    this.minRise = -smaller;
    this.maxRise = larger;
    if (this.drag?.moved) this.setRise(this.rise);
    else this.setLevel(this.currentLevel);
  }

  /** For a tap: one level further open, or from all the way back to small. */
  toggle(): void {
    this.setLevel(this.currentLevel === Level.Small ? Level.Open : Level.Small);
  }

  /** Brings back a panel that was put away. */
  show(): void {
    if (this.currentLevel === Level.Hidden) this.setLevel(Level.Small);
  }

  destroy(): void {
    const { parent, name } = this.options;
    this.listeners.abort();
    parent.classList.remove('panel-dragging');
    parent.style.removeProperty(`--${name}-rise`);
  }

  private listen(): void {
    const { root, handle } = this.options;
    const { signal } = this.listeners;
    handle.addEventListener(
      'click',
      () => {
        // Otherwise the button keeps focus and Space (jump) would press it again.
        handle.blur();
        this.toggle();
      },
      { signal },
    );
    root.addEventListener('pointerdown', (e) => this.startDrag(e), { signal });
    // Letting go after a drag must not also press what is under the finger.
    root.addEventListener(
      'click',
      (e) => {
        if (!this.dragged) return;
        this.dragged = false;
        e.stopPropagation();
      },
      { signal, capture: true },
    );
    window.addEventListener('pointermove', (e) => this.moveDrag(e), { signal });
    window.addEventListener('pointerup', (e) => this.endDrag(e), { signal });
    window.addEventListener('pointercancel', (e) => this.endDrag(e), { signal });
  }

  private startDrag(event: PointerEvent): void {
    if (this.drag || event.button !== 0) return;
    this.dragged = false;
    if (!this.options.mayDrag(event.target as Node)) return;
    this.drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startRise: this.rise,
      moved: false,
      recent: [{ y: event.clientY, time: event.timeStamp }],
    };
  }

  private moveDrag(event: PointerEvent): void {
    const { drag } = this;
    if (drag?.pointerId !== event.pointerId) return;
    drag.recent.push({ y: event.clientY, time: event.timeStamp });
    const distance = (event.clientY - drag.startY) * this.direction;
    if (!drag.moved) {
      if (Math.abs(distance) < DRAG_THRESHOLD) return;
      drag.moved = true;
      this.dragged = true;
      // Follow the finger directly instead of easing towards it.
      this.options.parent.classList.add('panel-dragging');
    }
    this.setRise(drag.startRise + distance);
  }

  private endDrag(event: PointerEvent): void {
    const { drag } = this;
    if (drag?.pointerId !== event.pointerId) return;
    this.drag = undefined;
    if (!drag.moved) return;
    this.options.parent.classList.remove('panel-dragging');
    this.setLevel(this.levelAfterDrag(getSpeed(drag.recent, event.timeStamp) * this.direction));
  }

  /** Of the finger on the screen that opens the panel: down is positive there. */
  private get direction(): 1 | -1 {
    return this.options.opens === 'down' ? 1 : -1;
  }

  /** A flick goes on to the next level that way; otherwise it is the nearest one. */
  private levelAfterDrag(speed: number): Level {
    const rises = [this.minRise, 0, this.maxRise];
    if (speed > FLICK_SPEED) return Math.min(rises.filter((rise) => rise <= this.rise).length, Level.Open);
    if (speed < -FLICK_SPEED) return Math.max(rises.filter((rise) => rise < this.rise).length - 1, Level.Hidden);
    const distances = rises.map((rise) => Math.abs(rise - this.rise));
    return distances.indexOf(Math.min(...distances));
  }

  private setLevel(level: Level): void {
    this.currentLevel = level;
    this.options.handle.ariaExpanded = String(level === Level.Open);
    this.setRise([this.minRise, 0, this.maxRise][level]);
    this.options.onLevel(level);
  }

  private setRise(rise: number): void {
    const { root, parent, name } = this.options;
    this.rise = Math.min(Math.max(rise, this.minRise), this.maxRise);
    root.classList.toggle('put-away', this.rise === this.minRise);
    // On the parent, as other buttons move along with the panel.
    parent.style.setProperty(`--${name}-rise`, `${this.rise}px`);
  }
}

/** How fast the finger was moving down just before `now`, in px/ms. */
function getSpeed(recent: Drag['recent'], now: number): number {
  const last = recent[recent.length - 1];
  const first = recent.find(({ time }) => now - time <= FLICK_TIME);
  return first && now > first.time ? (last.y - first.y) / (now - first.time) : 0;
}
