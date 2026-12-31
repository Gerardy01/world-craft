import type { PlayerInput } from '../entities/Player';
import './hudButton.css';
import { HIT_ICON } from './icons';
import './touchControls.css';

export interface TouchState extends PlayerInput {
  hit: boolean;
}

type Action = keyof TouchState;

const ICONS: Record<Action, string> = {
  left: '<path d="M15 4 5 12l10 8z"/>',
  right: '<path d="m9 4 10 8-10 8z"/>',
  jump: '<path d="m4 16 8-10 8 10z"/>',
  down: '<path d="m4 8 8 10 8-10z"/>',
  hit: HIT_ICON,
};

/**
 * On-screen buttons for touch devices: left/right on the left, jump and hit on the right, and down below jump while flying.
 * Tracks every finger separately, so moving and jumping work at the same time,
 * and a thumb can slide between buttons without lifting.
 */
export class TouchControls {
  private readonly root = document.createElement('div');
  private readonly buttons = new Map<Action, HTMLElement>();
  /** Finger (pointer id) to the button it is currently over, if any. */
  private readonly pointers = new Map<number, Action | undefined>();
  private readonly listeners = new AbortController();

  static isSupported(): boolean {
    return navigator.maxTouchPoints > 0;
  }

  constructor(parent: HTMLElement = document.body) {
    this.root.className = 'touch-controls';
    const upDown = document.createElement('div');
    upDown.className = 'touch-up-down';
    upDown.append(this.createButton('jump'), this.createButton('down'));
    this.root.append(
      createGroup('touch-left', this.createButton('left'), this.createButton('right')),
      createGroup('touch-right', upDown, this.createButton('hit')),
    );
    this.showDown(false);
    parent.append(this.root);

    const options = { signal: this.listeners.signal };
    this.root.addEventListener('pointerdown', (e) => this.track(e), options);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault(), options);
    window.addEventListener(
      'pointermove',
      (e) => {
        if (this.pointers.has(e.pointerId)) this.track(e);
      },
      options,
    );
    window.addEventListener('pointerup', (e) => this.release(e.pointerId), options);
    window.addEventListener('pointercancel', (e) => this.release(e.pointerId), options);
    // A finger lifted while the app is in the background never reports it.
    window.addEventListener('blur', () => this.releaseAll(), options);
  }

  get state(): TouchState {
    const held = new Set(this.pointers.values());
    return {
      left: held.has('left'),
      right: held.has('right'),
      jump: held.has('jump'),
      down: held.has('down'),
      hit: held.has('hit'),
    };
  }

  /** The button to go down, which is only for flying. */
  showDown(shown: boolean): void {
    this.buttons.get('down')!.hidden = !shown;
  }

  destroy(): void {
    this.listeners.abort();
    this.pointers.clear();
    this.root.remove();
  }

  private createButton(action: Action): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hud-button touch-button';
    button.dataset.action = action;
    button.ariaLabel = action;
    button.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[action]}</svg>`;
    this.buttons.set(action, button);
    return button;
  }

  private track(event: PointerEvent): void {
    event.preventDefault();
    const target = document.elementFromPoint(event.clientX, event.clientY);
    const button = target?.closest<HTMLElement>('.touch-button');
    this.pointers.set(event.pointerId, button?.dataset.action as Action | undefined);
    this.highlight();
  }

  private release(pointerId: number): void {
    if (this.pointers.delete(pointerId)) this.highlight();
  }

  private releaseAll(): void {
    this.pointers.clear();
    this.highlight();
  }

  private highlight(): void {
    const state = this.state;
    for (const [action, button] of this.buttons) {
      button.classList.toggle('pressed', state[action]);
    }
  }
}

function createGroup(className: string, ...buttons: HTMLElement[]): HTMLElement {
  const group = document.createElement('div');
  group.className = `touch-group ${className}`;
  group.append(...buttons);
  return group;
}
