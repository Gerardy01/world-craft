import type Phaser from 'phaser';
import { MAX_VIEW_TILES_LONG, TILE_SIZE } from './config';

interface Layer {
  /** How much of the camera's movement the layer makes: 0 is none, 1 is as much as the blocks. */
  follow: number;
  /** How fast it moves by itself, in pixels per second. */
  drift: number;
  /** The layer repeats after this many pixels. Has to be wider than the widest normal view. */
  width: number;
  /** `x` is in pixels, `height` is how far the bottom is above the ground, in tiles. */
  images: { image: string; x: number; height: number }[];
}

const [FAR_1, FAR_2, FAR_3] = [1, 2, 3].map((n) => `background/cloud-far-${n}.png`);
const [NEAR_1, NEAR_2, NEAR_3] = [1, 2, 3].map((n) => `background/cloud-near-${n}.png`);

/** Mountains are one image that repeats sideways: this wide, and used three times. */
const MOUNTAINS_WIDTH = 768;
const mountains = (image: string, follow: number, height: number): Layer => ({
  follow,
  drift: 0,
  width: 3 * MOUNTAINS_WIDTH,
  images: [0, 1, 2].map((i) => ({ image, x: i * MOUNTAINS_WIDTH, height })),
});

/** From far to near. */
const LAYERS: Layer[] = [
  mountains('background/mountains-far.png', 0.03, 0),
  // Ends in haze a bit below the ground, for when the player is high up.
  mountains('background/mountains-near.png', 0.06, -1.25),
  {
    follow: 0.08,
    drift: 1.5,
    width: 1600,
    images: [
      { image: FAR_1, x: 60, height: 3 },
      { image: FAR_2, x: 330, height: 4.5 },
      { image: FAR_3, x: 520, height: 2.5 },
      { image: FAR_1, x: 700, height: 7.5 },
      { image: FAR_2, x: 900, height: 3 },
      { image: FAR_3, x: 1130, height: 9 },
      { image: FAR_1, x: 1240, height: 4 },
      { image: FAR_2, x: 1450, height: 8 },
    ],
  },
  {
    follow: 0.2,
    drift: 4,
    width: 1800,
    images: [
      { image: NEAR_1, x: 150, height: 6 },
      { image: NEAR_2, x: 540, height: 4 },
      { image: NEAR_3, x: 880, height: 7.5 },
      { image: NEAR_2, x: 1240, height: 5 },
      { image: NEAR_1, x: 1560, height: 9 },
    ],
  },
];

/** Loads the images of the background. Call from a scene's `preload`. */
export function loadBackground(scene: Phaser.Scene): void {
  const paths = LAYERS.flatMap((layer) => layer.images.map(({ image }) => image));
  for (const path of new Set(paths)) scene.load.image(path, path);
}

/**
 * Mountains and clouds that move less than the world does, which makes them look far
 * away. The sky
 * behind them is the background of the page, as that is much cheaper to draw.
 */
export class Background {
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  /** Per layer, in the same order as its `images`. */
  private readonly images: Phaser.GameObjects.Image[][];
  private readonly groundY: number;

  /** `groundY` is the height of the ground in the world, in pixels. */
  constructor(scene: Phaser.Scene, groundY: number) {
    this.camera = scene.cameras.main;
    this.groundY = groundY;
    // Not moved by the camera: `update` puts the images in their place on the screen.
    this.images = LAYERS.map(({ images }) =>
      images.map(({ image }) => scene.add.image(0, 0, image).setOrigin(0.5, 1).setScrollFactor(0)),
    );
  }

  /** Call every frame. `time` is in ms, `visible` is whether any of the sky is in view. */
  update(time: number, visible: boolean): void {
    for (const image of this.images.flat()) image.setVisible(visible);
    if (!visible) return;

    const { width, height, scrollX, scrollY, zoom } = this.camera;
    // Zoomed out further than normal, the layers wouldn't fill the view: then they grow along
    const scale = Math.max(width / zoom / (MAX_VIEW_TILES_LONG * TILE_SIZE), 1);
    const [centerX, centerY] = [width / 2, height / 2];

    LAYERS.forEach((layer, i) => {
      const moved = (scrollX + centerX) * layer.follow + (time / 1000) * layer.drift;
      const cameraHeight = this.groundY - (scrollY + centerY);
      layer.images.forEach((item, j) => {
        // From the middle of the screen, so that zooming doesn't shift the images. What
        // leaves the layer on one side comes back on the other.
        const x = wrap(item.x - moved, layer.width) - layer.width / 2;
        const y = cameraHeight * layer.follow - item.height * TILE_SIZE;
        this.images[i][j].setPosition(centerX + x * scale, centerY + y * scale).setScale(scale);
      });
    });
  }
}

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}
