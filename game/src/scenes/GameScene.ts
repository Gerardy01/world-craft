import Phaser from 'phaser';
import { Background, loadBackground } from '../Background';
import type { TouchingPlayer } from '../blocks/behaviors';
import { getBlock } from '../blocks/blocks';
import { CameraZoom } from '../CameraZoom';
import type { TileState, WorldSnapshot } from '../net/protocol';
import { standingIn } from '../world/playerBox';
import {
  PLAYER_DIE_TIME,
  PLAYER_HIT_POINTS,
  PLAYER_HURT_COOLDOWN,
  PLAYER_RESTORE_TIME,
  REACH,
  TILE_SIZE,
} from '../config';
import { DroppedItemSprites } from '../DroppedItemSprites';
import { Character, loadCharacter } from '../entities/Character';
import { Player } from '../entities/Player';
import { BlockOverlay } from '../BlockOverlay';
import { HitSmoke, loadHitSmoke } from '../HitSmoke';
import { Inventory } from '../inventory/Inventory';
import type { WorldConnection, WorldEvents } from '../net/WorldConnection';
import { createNameLabel, placeNameLabel } from '../NameLabel';
import { RemotePlayers } from '../RemotePlayers';
import { loadSounds, Sounds } from '../Sounds';
import { createItemIcon, createTileset, loadBlockImages } from '../textures';
import { TileInput, type Tile } from '../TileInput';
import { ConnectionNotice } from '../ui/ConnectionNotice';
import { DevTool } from '../ui/DevTool';
import { FullscreenButton } from '../ui/FullscreenButton';
import { ItemDialog } from '../ui/ItemDialog';
import { InventoryPanel } from '../ui/InventoryPanel';
import { hideLoadingScreen } from '../ui/loadingScreen';
import { TouchControls } from '../ui/TouchControls';
import { getItemName } from '../items/items';
import { getDropTile } from '../world/dropTile';
import { DroppedItems } from '../world/DroppedItems';
import { Health } from '../world/Health';
import { getReach, isInArea, overlapsTile } from '../world/reach';
import { World } from '../world/World';
import { WorldTiles } from '../WorldTiles';

/** Time between hits while holding down, in ms. */
const HIT_DELAY = 220;
/** Same for placing. Shorter than walking past one tile takes, so rows have no gaps. */
const PLACE_DELAY = 100;
/** Time between telling the server where the player is, in ms. */
const MOVE_INTERVAL = 50;
/** The most a single frame counts towards those, in ms. */
const MAX_HELD_TIME = 50;

type Controls = Record<
  'left' | 'right' | 'up' | 'a' | 'd' | 'w' | 'space',
  Phaser.Input.Keyboard.Key
>;

export class GameScene extends Phaser.Scene {
  private background!: Background;
  private readonly connection: WorldConnection;
  private readonly snapshot: WorldSnapshot;
  private readonly world: World;
  private tiles!: WorldTiles;
  private player!: Player;
  private character!: Character;
  private readonly health = new Health(PLAYER_HIT_POINTS, PLAYER_RESTORE_TIME);
  private hurtAgainAt = 0;
  /** While the player is dead, until they are back at the main door. */
  private respawning?: Phaser.Time.TimerEvent;
  /** Time left until the held hit button hits again, in ms. */
  private hitButtonWait = 0;
  private tileInput!: TileInput;
  private blockOverlay!: BlockOverlay;
  private hitSmoke!: HitSmoke;
  private sounds!: Sounds;
  private inventoryPanel!: InventoryPanel;
  private inventory!: Inventory;
  /** Asking how many to drop or trash, or already closed. */
  private itemDialog?: ItemDialog;
  private droppedItems: DroppedItems;
  private droppedSprites!: DroppedItemSprites;
  private remotePlayers!: RemotePlayers;
  private connectionNotice!: ConnectionNotice;
  /** The player's own id in the world. */
  private playerId = 0;
  private online = true;
  /** Number of hits and placements per tile that the server hasn't answered to yet. */
  private readonly unanswered = new Map<string, number>();
  /** Goes up with every connection: answers from before a new one no longer count. */
  private connectionCount = 0;
  private lastMove = { x: NaN, y: NaN, facing: 0, time: 0 };
  private controls!: Controls;
  private touch?: TouchControls;

  /** `snapshot` is the world as it was when entering it through `connection`. */
  constructor(connection: WorldConnection, snapshot: WorldSnapshot) {
    super('GameScene');
    this.connection = connection;
    this.snapshot = snapshot;
    this.world = World.fromData(snapshot.world);
    this.droppedItems = new DroppedItems(snapshot.world.droppedItems);
  }

  preload(): void {
    loadBackground(this);
    loadBlockImages(this);
    loadHitSmoke(this);
    loadCharacter(this);
    loadSounds(this);
  }

  create(): void {
    createTileset(this);

    // What is created first is drawn behind the rest.
    this.background = new Background(this, (this.world.spawn.y + 1) * TILE_SIZE);
    this.tiles = new WorldTiles(this, this.world);
    this.droppedSprites = new DroppedItemSprites(this);
    this.blockOverlay = new BlockOverlay(this);
    this.hitSmoke = new HitSmoke(this);
    this.sounds = new Sounds(this);

    this.remotePlayers = new RemotePlayers(this);
    this.player = new Player(this, this.snapshot.you);
    this.character = new Character(this, this.player.x, this.player.y);
    const nameLabel = createNameLabel(this, this.snapshot.you.name);
    // Only after this has physics moved the player for this frame, so nothing trails behind.
    const followPlayer = (_time: number, delta: number) => {
      this.moveCharacter(delta);
      placeNameLabel(nameLabel, this.player);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, followPlayer);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, followPlayer),
    );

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
    this.inventoryPanel = new InventoryPanel(
      (itemId) => createItemIcon(this, itemId),
      {
        onSelect: () => this.tileInput.cancel(),
        onEquip: (itemId, equipped) => {
          if (this.online) this.connection.equip(itemId, equipped);
        },
        onDrop: (itemId) => this.askDrop(itemId),
        onTrash: (itemId) => this.askTrash(itemId),
      },
    );
    this.inventory = new Inventory((stacks) => {
      this.inventoryPanel.update(stacks);
      this.character.setEquipped(this.inventory.equipped);
      this.itemDialog?.update();
    });
    if (this.snapshot.devTool) {
      const devTool = new DevTool(
        (itemId) => createItemIcon(this, itemId),
        (itemId) => {
          if (this.online) this.connection.devGive(itemId);
        },
      );
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => devTool.destroy());
    }
    this.connectionNotice = new ConnectionNotice();
    const fullscreenButton = new FullscreenButton();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      zoom.destroy();
      this.tileInput.destroy();
      this.inventoryPanel.destroy();
      this.itemDialog?.close();
      fullscreenButton.destroy();
      this.connectionNotice.destroy();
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

    this.showSnapshot(this.snapshot);
    this.connection.listen(this.createEvents());
    hideLoadingScreen(this.game, () => this.sounds.playEntrance());
  }

  update(_time: number, delta: number): void {
    if (this.online && !this.respawning) this.play(delta);
    this.remotePlayers.update(delta);
    const { worldView } = this.cameras.main;
    this.droppedSprites.update(this.droppedItems, worldView, this.time.now);
    this.background.update(this.time.now, this.tiles.isSkyVisible(worldView));
  }

  /** Shows the player where their body is, doing what that is doing. */
  private moveCharacter(delta: number): void {
    const { x, y, facing, body } = this.player;
    const { velocity, blocked } = body;
    this.character.setPosition(x, y);
    // Walking against something gets nowhere, and without a connection everything stands still.
    const stopped = !this.online || (velocity.x < 0 ? blocked.left : blocked.right);
    const velocityX = stopped ? 0 : velocity.x;
    this.character.animate({ facing, velocityX, velocityY: velocity.y, onGround: blocked.down }, delta);
  }

  /** Everything the player does in a frame. */
  private play(delta: number): void {
    const { left, right, up, a, d, w, space } = this.controls;
    const touch = this.touch?.state;
    const input = {
      left: left.isDown || a.isDown || !!touch?.left,
      right: right.isDown || d.isDown || !!touch?.right,
      jump: up.isDown || w.isDown || space.isDown || !!touch?.jump,
    };
    if (this.player.applyInput(input, this.inventory.stats.walkSpeed)) this.sounds.play('jump');
    if (this.world.restoreBlocks(this.time.now)) this.blockOverlay.drawCracks(this.world);
    // A release during a stutter only arrives after it, so don't count the whole
    // stutter as holding: a single tap would hit twice.
    const heldTime = Math.min(delta, MAX_HELD_TIME);
    this.updateAction(heldTime);
    this.updateHitButton(!!touch?.hit, heldTime);
    if (performance.now() - this.lastMove.time >= MOVE_INTERVAL) this.sendMove();
  }

  /** Tells the server where the player is, if that changed. */
  private sendMove(): void {
    const { left: x, top: y } = this.player.body;
    const { facing } = this.player;
    const { lastMove } = this;
    if (x === lastMove.x && y === lastMove.y && facing === lastMove.facing) return;
    this.lastMove = { x, y, facing, time: performance.now() };
    this.connection.move(x, y, facing);
  }

  /** Hits or places a block, depending on what is selected in the inventory. */
  private updateAction(heldTime: number): void {
    const reach = getReach(this.player.body);
    const blockId = this.inventoryPanel.selectedBlock;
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

  /** The on-screen hit button always hits, whatever is selected in the inventory. */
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

    // Shown right away. The server does the same, and corrects this if it turned out differently.
    const result = this.world.hit(x, y, this.inventory.stats.hitPower, this.time.now);
    this.player.faceColumn(x);
    this.character.swing();
    this.showHit({ x, y }, result === 'broken');
    this.sounds.play(result === 'broken' ? 'break' : 'hit');
    if (result === 'broken') this.tiles.refresh(x, y);
    if (result !== 'none') this.blockOverlay.drawCracks(this.world);

    const answered = this.expectAnswer({ x, y });
    this.sendMove();
    this.connection.hit(x, y, (tile) => answered(() => tile));
    return true;
  }

  private askDrop(itemId: number): void {
    this.openItemDialog(itemId, 'Drop', (count) => {
      const { body, facing } = this.player;
      if (!getDropTile(this.world, body, facing)) return 'There is no room next to you. Move and try again.';
      // The server has to know which way they are facing.
      this.sendMove();
      this.connection.drop(itemId, count);
      return undefined;
    });
  }

  private askTrash(itemId: number): void {
    const warning = 'It will be gone for good. This can\'t be undone.';
    this.openItemDialog(
      itemId,
      'Trash',
      (count) => {
        this.connection.trash(itemId, count);
        return undefined;
      },
      warning,
    );
  }

  private openItemDialog(
    itemId: number,
    action: string,
    onDone: (count: number) => string | undefined,
    warning?: string,
  ): void {
    if (!this.online || this.respawning) return;
    this.tileInput.cancel();
    this.itemDialog?.close();
    this.itemDialog = new ItemDialog({
      action,
      itemName: getItemName(itemId),
      icon: createItemIcon(this, itemId),
      getMax: () => this.inventory.count(itemId),
      warning,
      onDone,
    });
  }

  /** Smoke over a tile: a big cloud for something breaking, a small one for the rest. */
  private puff({ x, y }: Tile, broken = false): void {
    this.hitSmoke.puff((x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE, broken);
  }

  /** Flash and smoke. Call before the tile is redrawn. */
  private showHit({ x, y }: Tile, broken: boolean): void {
    const index = this.tiles.getIndex(x, y);
    if (index !== undefined) this.blockOverlay.flash(x, y, index);
    this.puff({ x, y }, broken);
  }

  private place({ x, y }: Tile, blockId: number): boolean {
    const block = getBlock(blockId);
    if (!block) return false;
    if (block.solid && (overlapsTile(this.player.body, x, y) || this.remotePlayers.isAt(x, y))) return false;
    if (this.inventory.count(blockId) === 0 || !this.world.place(x, y, blockId)) return false;

    this.player.faceColumn(x);
    this.character.swing();
    this.tiles.refresh(x, y);
    this.puff({ x, y });
    this.sounds.play('place');
    // Building in front of a damaged wall restores it.
    this.blockOverlay.drawCracks(this.world);
    this.inventory.use(blockId);

    const answered = this.expectAnswer({ x, y });
    this.sendMove();
    this.connection.place(x, y, blockId, ({ tile, inventory }) =>
      answered(() => {
        this.inventory.answered(blockId, inventory);
        return tile;
      }),
    );
    return true;
  }

  /**
   * Call for something done to a tile that the server will answer to with what is there
   * now. Pass that answer to the returned function. With several of these on their way,
   * only the last answer counts, as the earlier ones don't include the later actions.
   */
  private expectAnswer({ x, y }: Tile): (getTile: () => TileState) => void {
    const key = `${x},${y}`;
    const { connectionCount } = this;
    this.unanswered.set(key, (this.unanswered.get(key) ?? 0) + 1);
    return (getTile) => {
      if (connectionCount !== this.connectionCount) return;
      const tile = getTile();
      const left = this.unanswered.get(key)! - 1;
      if (left > 0) {
        this.unanswered.set(key, left);
        return;
      }
      this.unanswered.delete(key);
      this.showTile(tile);
    };
  }

  /** Makes a tile what it is on the server. */
  private showTile(tile: TileState): void {
    if (this.world.setTile(tile, this.time.now)) this.tiles.refresh(tile.x, tile.y);
    this.blockOverlay.drawCracks(this.world);
  }

  /** What to do when the server tells that something happened in the world. */
  private createEvents(): WorldEvents {
    return {
      tile: (tile, hit, playerId) => {
        this.remotePlayers.swing(playerId);
        const soundX = (tile.x + 0.5) * TILE_SIZE;
        const soundY = (tile.y + 0.5) * TILE_SIZE;
        if (hit) {
          const { blockId, wallId } = this.world.getTile(tile.x, tile.y);
          const broken = tile.blockId !== blockId || tile.wallId !== wallId;
          this.showHit(tile, broken);
          this.sounds.playFromOther(broken ? 'break' : 'hit', soundX, soundY);
        } else {
          // Someone else placed something here
          this.puff(tile);
          this.sounds.playFromOther('place', soundX, soundY);
        }
        // Otherwise the answer that is still to come will be newer.
        if (!this.unanswered.has(`${tile.x},${tile.y}`)) this.showTile(tile);
      },
      itemDropped: (item, playerId) => {
        this.droppedItems.add(item);
        if (playerId === this.playerId) this.sounds.play('drop');
        else if (playerId !== undefined) this.sounds.playFromOther('drop', item.x, item.y);
      },
      itemPickedUp: (itemId, playerId) => {
        const item = this.droppedItems.remove(itemId);
        const isMine = playerId === this.playerId;
        const target = isMine ? this.player : this.remotePlayers.getSprite(playerId);
        if (item && target) this.droppedSprites.pickUp(item, target);
        if (isMine) this.sounds.play('pickup');
        else if (target) this.sounds.playFromOther('pickup', target.x, target.y);
      },
      inventory: (stacks) => this.inventory.update(stacks),
      playerJoined: (player) => this.remotePlayers.add(player),
      playerLeft: (id) => this.remotePlayers.remove(id),
      playerEquipped: (id, equipped) => this.remotePlayers.setEquipped(id, equipped),
      playerHurt: (id, died) => {
        this.remotePlayers.hurt(id, died);
        const sprite = this.remotePlayers.getSprite(id);
        if (sprite) this.sounds.playFromOther(died ? 'die' : 'hurt', sprite.x, sprite.y);
      },
      playersMoved: (players) => players.forEach((player) => this.remotePlayers.move(player)),
      moveTo: (x, y) => this.player.teleport({ x, y }),
      disconnected: () => this.setOnline(false),
      reconnected: (snapshot) => {
        this.connectionCount++;
        this.unanswered.clear();
        this.showSnapshot(snapshot);
        this.player.teleport(snapshot.you);
        this.setOnline(true);
      },
    };
  }

  /** Makes everything as it is on the server, except where the player is. */
  private showSnapshot({ world, damaged, you, players, inventory }: WorldSnapshot): void {
    world.blocks.forEach((blockId, index) => {
      const x = index % world.width;
      const y = Math.floor(index / world.width);
      const tile = { x, y, blockId, wallId: world.walls[index], damage: 0 };
      if (this.world.setTile(tile, this.time.now)) this.tiles.refresh(x, y);
    });
    for (const tile of damaged) this.world.setTile(tile, this.time.now);
    this.blockOverlay.drawCracks(this.world);

    this.droppedItems = new DroppedItems(world.droppedItems);
    this.droppedSprites.clear();
    this.inventory.reset(inventory);
    this.playerId = you.id;
    this.remotePlayers.clear();
    for (const player of players) this.remotePlayers.add(player);
  }

  /** Without a connection the player is frozen, as nothing they do would count. */
  private setOnline(online: boolean): void {
    this.online = online;
    this.connectionNotice.show(!online);
    this.itemDialog?.close();
    this.tileInput.cancel();
    this.blockOverlay.hideReach();
    if (online) this.physics.resume();
    else this.physics.pause();
  }

  /** Lets the blocks the player is touching do their thing. */
  private touchBlocks(): void {
    if (this.respawning) return;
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
    // Only now, so that nothing still bounces the player.
    if (killed) this.die();
  }

  /** Returns whether this used up the player's last hit points. */
  private hurtPlayer(damage: number): boolean {
    const { now } = this.time;
    if (now < this.hurtAgainAt) return false;
    this.hurtAgainAt = now + PLAYER_HURT_COOLDOWN;
    if (this.health.takeDamage(damage, now)) return true;
    this.character.hurt();
    this.sounds.play('hurt');
    this.connection.hurt(false);
    return false;
  }

  /** Leaves the player where they died for a moment, before they are back at the door. */
  private die(): void {
    this.character.die();
    this.sounds.play('die');
    this.connection.hurt(true);
    this.itemDialog?.close();
    this.tileInput.cancel();
    this.blockOverlay.hideReach();
    this.player.body.stop();
    this.player.body.enable = false;
    this.respawning = this.time.delayedCall(PLAYER_DIE_TIME, () => this.respawn());
  }

  /** Back to the main door with full hit points. */
  private respawn(): void {
    this.respawning?.remove();
    this.respawning = undefined;
    this.player.body.enable = true;
    this.character.revive();
    this.health.restore();
    this.tileInput.cancel();
    this.player.teleport(standingIn(this.world.spawn));
  }

  private tileAt(canvasX: number, canvasY: number): Tile {
    const point = this.cameras.main.getWorldPoint(canvasX, canvasY);
    return { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) };
  }
}
