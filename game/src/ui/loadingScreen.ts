import Phaser from 'phaser';

/** The first frames are the slowest (graphics setup), so keep them covered. */
const WARM_UP_FRAMES = 20;

/** Hides the loading screen once the game has warmed up. */
export function hideLoadingScreen(game: Phaser.Game): void {
  let frames = 0;
  const onFrame = () => {
    if (++frames < WARM_UP_FRAMES) return;
    game.events.off(Phaser.Core.Events.POST_RENDER, onFrame);
    document.getElementById('loading')!.hidden = true;
  };
  game.events.on(Phaser.Core.Events.POST_RENDER, onFrame);
}
