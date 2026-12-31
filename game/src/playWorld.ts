import Phaser from 'phaser';
import type { ApiClient } from './api/ApiClient';
import { audioContext } from './audioContext';
import { GameScene } from './scenes/GameScene';
import { prepareExitSound } from './Sounds';
import type { WorldSnapshot } from './net/protocol';
import type { EndReason, WorldConnection } from './net/WorldConnection';

/** Runs the game in a world, until the player leaves it or can't stay. */
export async function playWorld(
  api: ApiClient,
  connection: WorldConnection,
  snapshot: WorldSnapshot,
): Promise<EndReason | 'left'> {
  let leave!: () => void;
  const left = new Promise<'left'>((resolve) => {
    leave = () => resolve('left');
  });
  const game = startGame(api, connection, snapshot, leave);
  // Handy for poking at the game from the browser console during development.
  if (import.meta.env.DEV) Object.assign(window, { game });

  const reason = await Promise.race([left, connection.ended]);
  connection.close();
  // Only for leaving by choice, not for being put out
  const playExitSound = reason === 'left' ? prepareExitSound(game) : undefined;
  await stopGame(game);
  playExitSound?.();
  return reason;
}

function startGame(
  api: ApiClient,
  connection: WorldConnection,
  snapshot: WorldSnapshot,
  onLeave: () => void,
): Phaser.Game {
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
    audio: { context: audioContext },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 1200 } },
    },
    scene: new GameScene(api, connection, snapshot, onLeave),
  });

  // Phaser applies that same limit for as long as the page is unfocused, which on
  // phones can include right after a page load. Still pauses when the page is hidden.
  // Registered on the first step so it runs after Phaser's own blur handler.
  game.events.once(Phaser.Core.Events.STEP, () => {
    game.events.on(Phaser.Core.Events.BLUR, () => game.loop.focus());
  });
  return game;
}

async function stopGame(game: Phaser.Game): Promise<void> {
  const { renderer } = game;
  const gl = renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer ? renderer.gl : undefined;
  // Destroying the game doesn't shut its scene down, which is what removes the buttons.
  game.scene.stop('GameScene');
  await new Promise<void>((resolve) => {
    game.events.once(Phaser.Core.Events.DESTROY, () => resolve());
    game.destroy(true);
  });
  // Browsers only allow a few of these, and may take long to clean them up themselves.
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}
