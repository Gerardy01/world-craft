import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { MemoryWorldStore } from './world/MemoryWorldStore';

// The loading screen from index.html shows until the game has started.
const store = new MemoryWorldStore();
const world = await store.load();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Shows the sky, which is the background of the page (see index.html).
  transparent: true,
  pixelArt: true,
  // By default Phaser counts at most 1/60s per frame for the first 120 frames,
  // so a phone drawing slower than 60fps starts out in slow motion.
  fps: { panicMax: 0 },
  scale: {
    // The canvas always matches the screen; how much world is visible depends on it.
    mode: Phaser.Scale.RESIZE,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 1200 } },
  },
  scene: new GameScene(store, world),
});

// Phaser applies that same limit for as long as the page is unfocused, which on
// phones can include right after a page load. Still pauses when the page is hidden.
// Registered on the first step so it runs after Phaser's own blur handler.
game.events.once(Phaser.Core.Events.STEP, () => {
  game.events.on(Phaser.Core.Events.BLUR, () => game.loop.focus());
});

// Handy for poking at the game from the browser console during development.
if (import.meta.env.DEV) Object.assign(window, { game });
