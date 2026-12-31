// The screen in index.html that covers the page while something loads.
// Without Phaser, as it is needed before that is downloaded.

/** How full the bar is once each step of entering a world is done, from 0 to 1. */
export const LOADING_STEPS = { connected: 0.15, downloaded: 0.5, loaded: 0.9, ready: 1 } as const;

const screen = document.getElementById('loading')!;
const bar = document.getElementById('loading-bar')!;
const fill = document.getElementById('loading-fill')!;
/** How full the bar is, from 0 to 1. */
let progress = 0;

/** Shows the screen with an empty bar. If it is showing already, the bar stays as it is. */
export function showLoading(): void {
  if (!screen.hidden) return;
  progress = 0;
  draw();
  screen.hidden = false;
}

export function hideLoading(): void {
  screen.hidden = true;
}

/** Fills the bar up to here, from 0 to 1. It never goes back. */
export function setLoadingProgress(value: number): void {
  progress = Math.min(Math.max(value, progress), 1);
  draw();
}

/** Shows a message instead of the bar, for when nothing is going to happen anymore. */
export function showLoadingProblem(message: string): void {
  document.getElementById('loading-content')!.textContent = message;
  screen.hidden = false;
}

function draw(): void {
  fill.style.transform = `translateX(${(progress - 1) * 100}%)`;
  bar.ariaValueNow = String(Math.round(progress * 100));
}
