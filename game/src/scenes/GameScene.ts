import Phaser from 'phaser';
import { Background, loadBackground } from '../Background';
import type { Block } from '../blocks/Block';
import type { TouchingPlayer } from '../blocks/behaviors';
import { getBlock } from '../blocks/blocks';
import { CameraZoom } from '../CameraZoom';
import {
  PLAYER_HIT_POINTS,
  PLAYER_HURT_COOLDOWN,
  PLAYER_RESTORE_TIME,
  REACH,
  TILE_SIZE,
} from '../config';
import { DroppedItemSprites } from '../DroppedItemSprites';
import { Player } from '../entities/Player';
import { BlockOverlay } from '../BlockOverlay';
import { HitSmoke, loadHitSmoke } from '../HitSmoke';
import { Inventory } from '../inventory/Inventory';
import { MemoryInventoryStore } from '../inventory/MemoryInventoryStore';
import { createBlockIcon, createTextures, loadBlockImages } from '../textures';
import { TileInput, type Tile } from '../TileInput';
import { FullscreenButton } from '../ui/FullscreenButton';
import { Hotbar } from '../ui/Hotbar';
import { hideLoadingScreen } from '../ui/loadingScreen';
import { TouchControls } from '../ui/TouchControls';
import { DroppedItems } from '../world/DroppedItems';
import { Health } from '../world/Health';
import { getReach, isInArea, overlapsTile } from '../world/reach';
import { World } from '../world/World';
import type { WorldData, WorldStore } from '../world/WorldStore';
import { WorldTiles } from '../WorldTiles';

/** Time between hits while holding down, in ms. */
const HIT_DELAY = 220;
/** Same for placing. Shorter than walking past one tile takes, so rows have no gaps. */
const PLACE_DELAY = 100;
/** The most a single frame counts towards those, in ms. */
const MAX_HELD_TIME = 50;

type Controls = Record<
  'left' | 'right' | 'up' | 'a' | 'd' | 'w' | 'space',
  Phaser.Input.Keyboard.Key
>;

export class GameScene extends Phaser.Scene {
  private background!: Background;
  private readonly store: WorldStore;
  private readonly world: World;
  private tiles!: WorldTiles;
  private player!: Player;
  private readonly health = new Health(PLAYER_HIT_POINTS, PLAYER_RESTORE_TIME);
  private hurtAgainAt = 0;
  /** Time left until the held hit button hits again, in ms. */
  private hitButtonWait = 0;
  private tileInput!: TileInput;
  private blockOverlay!: BlockOverlay;
  private hitSmoke!: HitSmoke;
  private hotbar!: Hotbar;
  private inventory!: Inventory;
  private readonly droppedItems: DroppedItems;
  private droppedSprites!: DroppedItemSprites;
  private controls!: Controls;
  private touch?: TouchControls;

  /** `data` is the world as loaded from `store`, which gets all changes to it. */
  constructor(store: WorldStore, data: WorldData) {
    super('GameScene');
    this.store = store;
    this.world = World.fromData(data);
    this.droppedItems = new DroppedItems(data.droppedItems);
  }

  preload(): void {
    loadBackground(this);
    loadBlockImages(this);
    loadHitSmoke(this);
  }

  create(): void {
    createTextures(this);

    // What is created first is drawn behind the rest.
    this.background = new Background(this, (this.world.spawn.y + 1) * TILE_SIZE);
    this.tiles = new WorldTiles(this, this.world);
    this.droppedSprites = new DroppedItemSprites(this);
    this.blockOverlay = new BlockOverlay(this);
    this.hitSmoke = new HitSmoke(this);

    const spawn = this.spawnPoint();
    this.player = new Player(this, spawn.x, spawn.y);

    const widthPx = this.world.width * TILE_SIZE;
    const heightPx = this.world.height * TILE_SIZE;
    this.physics.world.setBounds(0, 0, widthPx, heightPx);
    this.physics.add.collider(this.player, this.tiles.blockLayer);
    // Every step, as a contact may be over by the end of a frame.
    this.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.touchBlocks, this);

    this.cameras.main.setBounds(0, 0, widthPx, heightPx);
    this.cameras.main.startFollow(this.player, true);

    const zoom = new CameraZoom(this, widthPx, heightPx);
    this.tileInput = new TileInput(this.game.canvas, (x, y) => this.tileAt(x, y));
    // Ending the press on a change of item keeps a finger that just placed the last
    // block from hitting it right away.
    this.hotbar = new Hotbar(
      (blockId) => createBlockIcon(this, blockId),
      () => this.tileInput.cancel(),
    );
    this.inventory = new Inventory(new MemoryInventoryStore(), (stacks) =>
      this.hotbar.update(stacks),
    );
    const fullscreenButton = new FullscreenButton();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      zoom.destroy();
      this.tileInput.destroy();
      this.hotbar.destroy();
      fullscreenButton.destroy();
    });

    this.controls = this.input.keyboard!.addKeys({
      left: 'LEFT',
      right: 'RIGHT',
      up: 'UP',
      a: 'A',
      d: 'D',
      w: 'W',
      space: 'SPACE',
    }) as Controls;

    if (TouchControls.isSupported()) {
      this.touch = new TouchControls();
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.touch?.destroy());
    }

    hideLoadingScreen(this.game);
  }

  update(_time: number, delta: number): void {
    const { left, right, up, a, d, w, space } = this.controls;
    const touch = this.touch?.state;
    this.player.applyInput({
      left: left.isDown || a.isDown || !!touch?.left,
      right: right.isDown || d.isDown || !!touch?.right,
      jump: up.isDown || w.isDown || space.isDown || !!touch?.jump,
    });
    if (this.world.restoreBlocks(this.time.now)) this.blockOverlay.drawCracks(this.world);
    this.pickUpItems();
    // A release during a stutter only arrives after it, so don't count the whole
    // stutter as holding: a single tap would hit twice.
    const heldTime = Math.min(delta, MAX_HELD_TIME);
    this.updateAction(heldTime);
    this.updateHitButton(!!touch?.hit, heldTime);
    const { worldView } = this.cameras.main;
    this.droppedSprites.update(this.droppedItems, worldView, this.time.now);
    this.background.update(this.time.now, this.tiles.isSkyVisible(worldView));
  }

  /** Hits or places a block, depending on what is selected in the hotbar. */
  private updateAction(heldTime: number): void {
    const reach = getReach(this.player.body);
    const blockId = this.hotbar.selected;
    if (blockId === undefined) this.blockOverlay.hideReach();
    else this.blockOverlay.drawReach(reach, this.world);

    const tile = this.tileInput.poll(heldTime);
    if (!tile || !isInArea(reach, tile.x, tile.y)) return;

    if (blockId === undefined) {
      if (this.hit(tile)) this.tileInput.confirm(HIT_DELAY);
    } else if (this.place(tile, blockId)) {
      this.tileInput.confirm(PLACE_DELAY);
    }
  }

  /** The on-screen hit button always hits, whatever is selected in the hotbar. */
  private updateHitButton(held: boolean, heldTime: number): void {
    if (!held) {
      this.hitButtonWait = 0;
      return;
    }
    this.hitButtonWait -= heldTime;
    if (this.hitButtonWait > 0) return;
    const tile = this.tileInFront();
    if (tile && this.hit(tile)) this.hitButtonWait = HIT_DELAY;
  }

  /**
   * The nearest tile straight ahead, within reach, with a solid block or a wall to
   * hit. A tile's block goes first, then its wall, before moving one tile further.
   */
  private tileInFront(): Tile | undefined {
    const { body, facing } = this.player;
    const reach = getReach(body);
    const y = Math.floor(body.center.y / TILE_SIZE);
    const end = facing > 0 ? reach.right : reach.left;
    for (let x = end - facing * (REACH - 1); x !== end + facing; x += facing) {
      const target = this.world.getHitTarget(x, y);
      // Not the main door, which would be in the way of what is behind it.
      if (target && (target.solid || target.layer === 'wall')) return { x, y };
    }
    return undefined;
  }

  private hit({ x, y }: Tile): boolean {
    const block = this.world.getHitTarget(x, y);
    if (!block) return false;

    const result = this.world.hit(x, y, this.time.now);
    const index = this.tiles.getIndex(x, y);
    if (index !== undefined) this.blockOverlay.flash(x, y, index);
    this.hitSmoke.puff((x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE, result === 'broken');
    if (result === 'broken') {
      this.tileChanged(x, y);
      this.dropItem(block, { x, y });
    }
    if (result !== 'none') this.blockOverlay.drawCracks(this.world);
    return true;
  }

  private dropItem(block: Block, { x, y }: Tile): void {
    const { itemId, count, mode } = block.drop;
    if (mode === 'inventory') this.inventory.add(itemId, count);
    else this.save(this.store.addDroppedItem(this.droppedItems.drop(itemId, x, y, count)));
  }

  private pickUpItems(): void {
    for (const item of this.droppedItems.pickUp(this.player.body)) {
      this.inventory.add(item.itemId, item.count);
      this.droppedSprites.pickUp(item, this.player);
      this.save(this.store.removeDroppedItem(item.id));
    }
  }

  private place({ x, y }: Tile, blockId: number): boolean {
    const block = getBlock(blockId);
    if (!block || (block.solid && overlapsTile(this.player.body, x, y))) return false;
    if (this.inventory.count(blockId) === 0 || !this.world.place(x, y, blockId)) return false;

    this.tileChanged(x, y);
    // Building in front of a damaged wall restores it.
    this.blockOverlay.drawCracks(this.world);
    this.inventory.remove(blockId);
    return true;
  }

  /** Shows and saves what is now in a tile. */
  private tileChanged(x: number, y: number): void {
    this.tiles.refresh(x, y);
    const blockId = this.world.getBlockId(x, y);
    const wallId = this.world.getWallId(x, y);
    this.save(this.store.setTile({ x, y, blockId, wallId }));
  }

  /** The game carries on without waiting for the store. */
  private save(request: Promise<void>): void {
    request.catch((error: unknown) => console.warn('Could not save a change to the world', error));
  }

  /** Centre of the main door, in pixels. */
  private spawnPoint(): { x: number; y: number } {
    const { x, y } = this.world.spawn;
    return { x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE };
  }

  /** Lets the blocks the player is touching do their thing. */
  private touchBlocks(): void {
    const { body } = this.player;
    let killed = false;
    const player: TouchingPlayer = {
      hurt: (damage) => {
        if (this.hurtPlayer(damage)) killed = true;
      },
      kill: () => {
        killed = true;
      },
      bounce: (side) => this.player.bounce(side),
    };
    for (const { block, side } of this.world.getTouched(body, body.blocked)) {
      block.onTouch({ player, side });
    }
    // Only now, so that nothing still bounces the player once they are back at the door.
    if (killed) this.respawn();
  }

  /** Returns whether this used up the player's last hit points. */
  private hurtPlayer(damage: number): boolean {
    const { now } = this.time;
    if (now < this.hurtAgainAt) return false;
    this.hurtAgainAt = now + PLAYER_HURT_COOLDOWN;
    return this.health.takeDamage(damage, now);
  }

  /** Back to the main door with full hit points. */
  private respawn(): void {
    this.health.restore();
    this.tileInput.cancel();
    const { x, y } = this.spawnPoint();
    this.player.teleport(x, y);
  }

  private tileAt(canvasX: number, canvasY: number): Tile {
    const point = this.cameras.main.getWorldPoint(canvasX, canvasY);
    return { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) };
  }
}
