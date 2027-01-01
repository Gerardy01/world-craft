import type Phaser from 'phaser';
import { createItemSprite } from './DroppedItemSprites';
import type { TradeItem } from './net/protocol';

/** How long an item is on its way, and how long after the one before it goes, in ms. */
const FLY_TIME = 800;
const GAP_TIME = 180;
/** How high they go over the two players, in pixels. */
const HEIGHT = 56;
/** Of an item at its biggest, halfway. */
const MIDWAY_SCALE = 1.5;

interface Position {
  x: number;
  y: number;
}

/** Shows items going from one player to another. */
export class TradedItemSprites {
  private readonly scene: Phaser.Scene;
  /** In front of the players. */
  private readonly container: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container();
  }

  /** They go over one by one, in a bow. `from` and `to` may move in the meantime. */
  fly(items: readonly TradeItem[], from: Position, to: Position): void {
    items.forEach(({ itemId, count }, index) => {
      const sprite = createItemSprite(this.scene, itemId, count).setVisible(false);
      this.container.add(sprite);
      const flight = { progress: 0 };
      this.scene.tweens.add({
        targets: flight,
        progress: 1,
        delay: index * GAP_TIME,
        duration: FLY_TIME,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          const { progress } = flight;
          // From 0 to 1 halfway, and back
          const bow = Math.sin(progress * Math.PI);
          sprite
            .setVisible(true)
            .setPosition(from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress - bow * HEIGHT)
            .setScale(0.4 + bow * (MIDWAY_SCALE - 0.4));
        },
        onComplete: () => sprite.destroy(),
      });
    });
  }
}
