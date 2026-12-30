import Phaser from 'phaser';

/** The first frames are the slowest (graphics setup), so keep them covered. */
const WARM_UP_FRAMES = 20;

/** Removes the loading screen from index.html once the game has warmed up. */
export function hideLoadingScreen(game: Phaser.Game): void {
  let frames = 0;
  const onFrame = () => {
    if (++frames < WARM_UP_FRAMES) return;
    game.events.off(Phaser.Core.Events.POST_RENDER, onFrame);
    document.getElementById('loading')?.remove();
  };
  game.events.on(Phaser.Core.Events.POST_RENDER, onFrame);
}
