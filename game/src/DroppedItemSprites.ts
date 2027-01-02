import type Phaser from 'phaser';
import { DROPPED_ITEM_SIZE, DROPPED_ITEM_VIEW_MARGIN, TILE_SIZE } from './config';
import { getItemTexture } from './textures';
import type { Dropped, DroppedItem, DroppedItems } from './world/DroppedItems';

/** How far items float up and down, in pixels, and how long that takes, in ms. */
const FLOAT_DISTANCE = 2;
const FLOAT_TIME = 1400;

type ItemSprite = Phaser.GameObjects.Container | Phaser.GameObjects.Image;

/** Draws what is lying around in the world: items, or with another type gems. Only those near the view have a sprite. */
export class DroppedItemSprites<Item extends Dropped = DroppedItem> {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  /** By the id of what was dropped. */
  private readonly sprites = new Map<number, ItemSprite>();
  private readonly draw: (item: Item) => ItemSprite;

  /** `draw` makes the sprite of an item, wherever that is. */
  constructor(scene: Phaser.Scene, draw: (item: Item) => ItemSprite) {
    this.scene = scene;
    this.draw = draw;
    this.container = scene.add.container();
  }

  /** Call every frame. `time` is in ms, `view` is the part of the world on screen, in pixels. */
  update(items: DroppedItems<Item>, view: Phaser.Geom.Rectangle, time: number): void {
    const margin = DROPPED_ITEM_VIEW_MARGIN * TILE_SIZE;
    const nearby = items.inArea({
      left: view.left - margin,
      right: view.right + margin,
      top: view.top - margin,
      bottom: view.bottom + margin,
    });

    const gone = new Set(this.sprites.keys());
    for (const item of nearby) {
      gone.delete(item.id);
      const sprite = this.sprites.get(item.id) ?? this.createSprite(item);
      // The id sets them apart, so that they don't all float in step.
      const phase = (time / FLOAT_TIME + item.id * 0.3) * Math.PI * 2;
      sprite.y = item.y + Math.sin(phase) * FLOAT_DISTANCE;
    }
    for (const id of gone) {
      this.sprites.get(id)!.destroy();
      this.sprites.delete(id);
    }
  }

  /** Removes an item with a short animation towards whoever picked it up, or what it became a part of. */
  pickUp({ id }: Dropped, target: { x: number; y: number }): void {
    const sprite = this.sprites.get(id);
    if (!sprite) return;
    this.sprites.delete(id);
    this.scene.tweens.add({
      targets: sprite,
      x: target.x,
      y: target.y,
      scale: 0,
      duration: 120,
      onComplete: () => sprite.destroy(),
    });
  }

  /** Forgets all sprites; `update` makes them again where needed. */
  clear(): void {
    for (const sprite of this.sprites.values()) sprite.destroy();
    this.sprites.clear();
  }

  private createSprite(item: Item): ItemSprite {
    const sprite = this.draw(item).setPosition(item.x, item.y);
    this.container.add(sprite);
    this.sprites.set(item.id, sprite);
    return sprite;
  }
}

/** An item to show in the world, with how many there are if that is more than one. */
export function createItemSprite(scene: Phaser.Scene, itemId: number, count: number): Phaser.GameObjects.Container {
  const image = scene.add.image(0, 0, getItemTexture(scene, itemId)).setDisplaySize(DROPPED_ITEM_SIZE, DROPPED_ITEM_SIZE);
  const sprite = scene.add.container(0, 0, image);
  if (count > 1) sprite.add(createCount(scene, count));
  return sprite;
}

function createCount(scene: Phaser.Scene, count: number): Phaser.GameObjects.Text {
  return scene.add
    .text(DROPPED_ITEM_SIZE / 2 + 2, DROPPED_ITEM_SIZE / 2 + 3, String(count), {
      fontFamily: 'system-ui, sans-serif',
      fontSize: 9,
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#000000',
      strokeThickness: 2,
      // Stays sharp when zoomed in
      resolution: 4,
    })
    .setOrigin(1, 1);
}
