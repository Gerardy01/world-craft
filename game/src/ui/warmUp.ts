import Phaser from 'phaser';
import { hideLoading, LOADING_STEPS, setLoadingProgress } from './loadingScreen';

/** The first frames are the slowest (graphics setup), so keep them covered. */
const WARM_UP_FRAMES = 20;

/** Hides the loading screen once the game has warmed up, and then calls `onHidden`. */
export function hideLoadingWhenWarm(game: Phaser.Game, onHidden: () => void): void {
  const { loaded, ready } = LOADING_STEPS;
  let frames = 0;
  const onFrame = () => {
    setLoadingProgress(loaded + (++frames / WARM_UP_FRAMES) * (ready - loaded));
    if (frames < WARM_UP_FRAMES) return;
    game.events.off(Phaser.Core.Events.POST_RENDER, onFrame);
    hideLoading();
    onHidden();
  };
  game.events.on(Phaser.Core.Events.POST_RENDER, onFrame);
}
