import Phaser from 'phaser';
import type { ApiClient } from '../api/ApiClient';
import { Background, loadBackground } from '../Background';
import type { TouchingPlayer } from '../blocks/behaviors';
import type { Block } from '../blocks/Block';
import { getBlock } from '../blocks/blocks';
import { CameraZoom } from '../CameraZoom';
import type { Chat } from '../chat/Chat';
import type {
  AreaLockInfo,
  PlayerStatus,
  PlayerTag,
  TileState,
  TradeItem,
  WorldAccess,
  WorldSnapshot,
} from '../net/protocol';
import { standingIn } from '../world/playerBox';
import {
  PLAYER_DIE_TIME,
  PLAYER_HIT_POINTS,
  PLAYER_HURT_COOLDOWN,
  PLAYER_RESTORE_TIME,
  REACH,
  TILE_SIZE,
} from '../config';
import { createItemSprite, DroppedItemSprites } from '../DroppedItemSprites';
import { Character, loadCharacter } from '../entities/Character';
import { Player } from '../entities/Player';
import { BlockOverlay } from '../BlockOverlay';
import { BlockWrenches } from '../BlockWrenches';
import { AreaLockDialog } from '../friends/AreaLockDialog';
import { BlockLockDialog } from '../friends/BlockLockDialog';
import { Friends } from '../friends/Friends';
import { FriendsMenu } from '../friends/FriendsMenu';
import { LockDialog } from '../friends/LockDialog';
import { PlayerDialog } from '../friends/PlayerDialog';
import { SignDialog } from '../friends/SignDialog';
import { GemCounter } from '../gems/GemCounter';
import { createGemSprite, loadGems, type DroppedGem } from '../gems/gemSizes';
import { HitSmoke, loadHitSmoke } from '../HitSmoke';
import { HitWind, loadHitWind } from '../HitWind';
import { Inventory } from '../inventory/Inventory';
import { LockedAreas } from '../LockedAreas';
import type { WorldConnection, WorldEvents } from '../net/WorldConnection';
import { AddGemsDialog } from '../mod/AddGemsDialog';
import { AddItemDialog } from '../mod/AddItemDialog';
import { ChangeNameDialog } from '../mod/ChangeNameDialog';
import { ClearWorldDialog } from '../mod/ClearWorldDialog';
import { ModMenu } from '../mod/ModMenu';
import { ModPowers } from '../mod/ModPowers';
import { NameLabel } from '../NameLabel';
import { OpeningBlocks } from '../OpeningBlocks';
import { PlatformCollider } from '../PlatformCollider';
import { RemotePlayers } from '../RemotePlayers';
import { loadSounds, Sounds } from '../Sounds';
import { createItemIcon, createTileset, loadBlockImages } from '../textures';
import { TileInput, type Tile } from '../TileInput';
import { ShopDialog } from '../shop/ShopDialog';
import { TradedItemSprites } from '../TradedItemSprites';
import { Trading } from '../trade/Trading';
import { ConnectionNotice } from '../ui/ConnectionNotice';
import { GameMenu } from '../ui/GameMenu';
import { FullscreenButton } from '../ui/FullscreenButton';
import { ItemDialog } from '../ui/ItemDialog';
import { createHudColumn } from '../ui/hudColumn';
import { InventoryPanel } from '../ui/InventoryPanel';
import { LOADING_STEPS, setLoadingProgress } from '../ui/loadingScreen';
import { Toast } from '../ui/Toast';
import { TouchControls } from '../ui/TouchControls';
import { hideLoadingWhenWarm } from '../ui/warmUp';
import { addBonuses, getItemName } from '../items/items';
import type { PlayerStats } from '../items/stats';
import { getTileAccess, isSolidFor, mayHit, mayPlace, type TileAccess } from '../world/access';
import { AreaLocks } from '../world/AreaLocks';
import { getDropTile } from '../world/dropTile';
import { DroppedItems } from '../world/DroppedItems';
import { Health } from '../world/Health';
import { getReach, isInArea, overlapsTile, type TileArea } from '../world/reach';
import { Signs } from '../world/Signs';
import { World } from '../world/World';
import { WorldTiles } from '../WorldTiles';

/** Time between hits while holding down, in ms. */
const HIT_DELAY = 220;
/** Same for placing. Shorter than walking past one tile takes, so rows have no gaps. */
const PLACE_DELAY = 100;
/** Time between telling the server where the player is, in ms. */
const MOVE_INTERVAL = 50;
/** No interacting this soon after arriving at the main door, in ms: that hit was meant for something else. */
const ARRIVE_TIME = 1000;
/** The most a single frame counts towards those, in ms. */
const MAX_HELD_TIME = 50;

/** A window about a block. */
interface BlockDialog {
  close(): void;
  /** Called when players came, left, or may do something else now. */
  updatePlayers?(): void;
}

type Controls = Record<
  'left' | 'right' | 'up' | 'down' | 'a' | 'd' | 'w' | 's' | 'space',
  Phaser.Input.Keyboard.Key
>;

/** The middle of a tile, in pixels. */
function toTileCentre({ x, y }: Tile): { x: number; y: number } {
  return { x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE };
}

export class GameScene extends Phaser.Scene {
  private background!: Background;
  private readonly api: ApiClient;
  private readonly connection: WorldConnection;
  private readonly snapshot: WorldSnapshot;
  private readonly chat: Chat;
  private readonly onLeave: (goTo?: string) => void;
  private readonly world: World;
  private tiles!: WorldTiles;
  private player!: Player;
  private nameLabel!: NameLabel;
  /** What `nameLabel` shows. */
  private tag: PlayerTag;
  /** What shows beside the player, as the others were last told. */
  private status: PlayerStatus = null;
  /** Whether the chat last told that this player is here. */
  private announced = false;
  private character!: Character;
  private readonly health = new Health(PLAYER_HIT_POINTS, PLAYER_RESTORE_TIME);
  private hurtAgainAt = 0;
  /** While the player is dead, until they are back at the main door. */
  private respawning?: Phaser.Time.TimerEvent;
  /** Time left until the held hit button hits again, in ms. */
  private hitButtonWait = 0;
  private hitButtonHeld = false;
  private interactAt = 0;
  private tileInput!: TileInput;
  private blockOverlay!: BlockOverlay;
  private hitSmoke!: HitSmoke;
  private hitWind!: HitWind;
  private sounds!: Sounds;
  private inventoryPanel!: InventoryPanel;
  private inventory!: Inventory;
  /** How many the player has. */
  private gems = 0;
  private gemCounter!: GemCounter;
  /** Open, or already closed. */
  private shopDialog?: ShopDialog;
  /** Asking how many to drop or trash, or already closed. */
  private itemDialog?: ItemDialog;
  private droppedItems: DroppedItems;
  private droppedSprites!: DroppedItemSprites;
  private droppedGems: DroppedItems<DroppedGem>;
  private gemSprites!: DroppedItemSprites<DroppedGem>;
  private remotePlayers!: RemotePlayers;
  private connectionNotice!: ConnectionNotice;
  private toast!: Toast;
  /** Without the area locks, see `getAccessAt`. */
  private access: WorldAccess;
  private readonly areaLocks: AreaLocks;
  private readonly signs: Signs;
  private lockedAreas!: LockedAreas;
  private readonly friends: Friends;
  private readonly powers = new ModPowers(() => this.applyPowers());
  private modMenu!: ModMenu;
  private zoom!: CameraZoom;
  /** Open, or already closed. */
  private addItemDialog?: AddItemDialog;
  private addGemsDialog?: AddGemsDialog;
  private changeNameDialog?: ChangeNameDialog;
  private clearWorldDialog?: ClearWorldDialog;
  /** About another player, or already closed. */
  private playerDialog?: PlayerDialog;
  private trading!: Trading;
  private tradedSprites!: TradedItemSprites;
  private blockWrenches!: BlockWrenches;
  private openingBlocks!: OpeningBlocks;
  /** About a block, or already closed. */
  private blockDialog?: BlockDialog;
  /** Where that block is, and what the player could do there. */
  private blockDialogFor?: Tile & { role: TileAccess['role'] };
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

  /**
   * `snapshot` is the world as it was when entering it through `connection`. `chat` goes on after the visit.
   * `onLeave` ends the visit, to go to another world if that is given.
   */
  constructor(
    api: ApiClient,
    connection: WorldConnection,
    snapshot: WorldSnapshot,
    chat: Chat,
    onLeave: (goTo?: string) => void,
  ) {
    super('GameScene');
    this.api = api;
    this.connection = connection;
    this.snapshot = snapshot;
    this.chat = chat;
    this.onLeave = onLeave;
    this.access = snapshot.access;
    this.tag = snapshot.you;
    this.friends = new Friends(api);
    this.world = World.fromData(snapshot.world);
    this.signs = new Signs(this.world);
    this.areaLocks = new AreaLocks(snapshot.world.width);
    this.areaLocks.reset(snapshot.areaLocks);
    this.droppedItems = new DroppedItems(snapshot.world.droppedItems);
    this.droppedGems = new DroppedItems(snapshot.world.droppedGems);
  }

  preload(): void {
    const { downloaded, loaded } = LOADING_STEPS;
    // How much of the images and sounds is there, from 0 to 1.
    this.load.on(Phaser.Loader.Events.PROGRESS, (done: number) => {
      setLoadingProgress(downloaded + done * (loaded - downloaded));
    });
    loadBackground(this);
    loadBlockImages(this);
    loadHitSmoke(this);
    loadHitWind(this);
    loadCharacter(this);
    loadGems(this);
    loadSounds(this);
  }

  create(): void {
    createTileset(this);

    // What is created first is drawn behind the rest.
    this.background = new Background(this, (this.world.spawn.y + 1) * TILE_SIZE);
    this.tiles = new WorldTiles(this, this.world, (block, x, y) => this.isClosedAt(block, x, y));
    this.droppedSprites = new DroppedItemSprites(this, ({ itemId, count }) => createItemSprite(this, itemId, count));
    this.gemSprites = new DroppedItemSprites(this, (gem) => createGemSprite(this, gem));
    this.lockedAreas = new LockedAreas(
      this,
      this.areaLocks,
      this.world.width,
      ({ x, y }) => this.getAccessAt(x, y).role !== 'visitor',
    );
    this.blockOverlay = new BlockOverlay(this);
    this.hitSmoke = new HitSmoke(this);
    this.sounds = new Sounds(this);

    this.remotePlayers = new RemotePlayers(this, (id) => {
      this.playerDialog?.close();
      this.playerDialog = new PlayerDialog(this.friends, this.remotePlayers.getName(id) ?? '', {
        trade: () => this.connection.trade(id),
        isCoAdmin: () => {
          const { owner, role } = this.access;
          const tag = this.remotePlayers.getTag(id);
          // Nobody can do anything about the owner.
          const mayManage = owner !== null && role !== 'visitor' && !tag?.owner;
          return mayManage ? tag?.coAdmin : undefined;
        },
        pull: () => {
          // The server has to know where to.
          this.sendMove();
          return this.connection.pull(id);
        },
        kill: () => this.connection.kill(id),
        maySetCoAdmin: () => this.access.role === 'owner',
        setCoAdmin: (coAdmin) => this.connection.setCoAdmin(id, coAdmin),
        ban: () => this.connection.ban(id),
      });
    });
    this.blockWrenches = new BlockWrenches(this, this.world, (tile) => this.wrench(tile));
    this.openingBlocks = new OpeningBlocks(this.world, this.tiles, (name, isMine, x, y) => {
      if (isMine) this.sounds.play(name);
      else this.sounds.playFromOther(name, x, y);
    });
    this.player = new Player(this, this.snapshot.you);
    this.character = new Character(this, this.player.x, this.player.y);
    this.hitWind = new HitWind(this);
    this.tradedSprites = new TradedItemSprites(this);
    this.nameLabel = new NameLabel(this, this.snapshot.you, this.player);
    // Only after this has physics moved the player for this frame, so nothing trails behind.
    const followPlayer = (_time: number, delta: number) => {
      this.moveCharacter(delta);
      this.nameLabel.follow(this.player);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, followPlayer);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, followPlayer),
    );

    const widthPx = this.world.width * TILE_SIZE;
    const heightPx = this.world.height * TILE_SIZE;
    this.physics.world.setBounds(0, 0, widthPx, heightPx);
    new PlatformCollider(this, this.player, this.world);
    this.physics.add.collider(this.player, this.tiles.blockLayer);
    // Every step, as a contact may be over by the end of a frame.
    this.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.touchBlocks, this);

    this.cameras.main.setBounds(0, 0, widthPx, heightPx);
    this.cameras.main.startFollow(this.player, true);

    this.zoom = new CameraZoom(this, widthPx, heightPx);
    this.tileInput = new TileInput(this.game.canvas, (x, y) => this.tileAt(x, y));
    // Ending the press on a change of item keeps a finger that just placed the last
    // block from hitting it right away.
    this.inventoryPanel = new InventoryPanel(
      (itemId) => createItemIcon(this, itemId),
      {
        onSelect: () => {
          this.tileInput.cancel();
          this.showLocks();
        },
        onEquip: (itemId, equipped) => {
          if (this.online) this.connection.equip(itemId, equipped);
        },
        onDrop: (itemId) => this.askDrop(itemId),
        onTrash: (itemId) => this.askTrash(itemId),
      },
    );
    this.trading = new Trading(this.connection, {
      picker: this.inventoryPanel,
      getCount: (itemId) => this.inventory.count(itemId),
      getName: (id) => this.remotePlayers.getName(id) ?? '',
      createIcon: (itemId) => createItemIcon(this, itemId),
      tell: (message) => this.toast.show(message),
      onOpen: () => {
        this.tileInput.cancel();
        this.itemDialog?.close();
        this.playerDialog?.close();
        this.shopDialog?.close();
      },
    });
    this.inventory = new Inventory((stacks) => {
      this.inventoryPanel.update(stacks);
      this.character.setEquipped(this.inventory.equipped);
      this.itemDialog?.update();
      this.shopDialog?.update();
      this.trading.updateItems();
    });
    const hudColumn = createHudColumn();
    this.gemCounter = new GemCounter(hudColumn, () => this.openShop());
    this.modMenu = new ModMenu(
      this.powers,
      {
        setPower: async (key, active) => {
          // Out of the ground while that can still be any distance away
          if (key === 'moveAnywhere' && !active) this.leaveClosedBlock();
          // Until here with the powers they had
          this.sendMove();
          await this.connection.setPower(key, active);
          this.powers.set(key, active);
        },
        open: {
          addItem: () => this.openAddItem(),
          addGems: () => this.openAddGems(),
          changeName: () => this.openChangeName(),
          clearWorld: () => this.openClearWorld(),
        },
      },
      hudColumn,
    );
    this.connectionNotice = new ConnectionNotice();
    this.toast = new Toast();
    const fullscreenButton = new FullscreenButton(hudColumn);
    const menu = new GameMenu(this.snapshot.world.name, {
      onShop: () => this.openShop(),
      onRespawn: () => {
        if (this.online && !this.respawning) this.die();
      },
      onExit: () => this.onLeave(),
    });
    const friendsMenu = new FriendsMenu(
      this.friends,
      this.snapshot.world.name,
      (world) => this.onLeave(world),
      hudColumn,
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      friendsMenu.destroy();
      this.modMenu.destroy();
      this.shopDialog?.close();
      this.addItemDialog?.close();
      this.addGemsDialog?.close();
      this.changeNameDialog?.close();
      this.clearWorldDialog?.close();
      this.playerDialog?.close();
      this.blockDialog?.close();
      this.trading.close();
      this.zoom.destroy();
      this.tileInput.destroy();
      this.inventoryPanel.destroy();
      this.itemDialog?.close();
      fullscreenButton.destroy();
      hudColumn.remove();
      menu.destroy();
      this.connectionNotice.destroy();
      this.toast.destroy();
    });

    this.controls = this.input.keyboard!.addKeys({
      left: 'LEFT',
      right: 'RIGHT',
      up: 'UP',
      down: 'DOWN',
      a: 'A',
      d: 'D',
      w: 'W',
      s: 'S',
      space: 'SPACE',
    }) as Controls;

    if (TouchControls.isSupported()) {
      this.touch = new TouchControls();
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.touch?.destroy());
    }

    this.chat.enterWorld((text) => this.say(text), hudColumn);

    this.showSnapshot(this.snapshot);
    this.connection.listen(this.createEvents());
    void this.friends.refresh();
    hideLoadingWhenWarm(this.game, () => {
      this.sounds.playEntrance();
      this.interactAt = this.time.now + ARRIVE_TIME;
    });
  }

  update(_time: number, delta: number): void {
    if (this.online && !this.respawning) this.play(delta);
    this.updateStatus();
    this.nameLabel.showSign(this.readTile(this.standingTile));
    this.remotePlayers.update(delta);
    this.openingBlocks.update(this.playerArea, this.remotePlayers.getShownBoxes(), delta);
    const { worldView } = this.cameras.main;
    this.lockedAreas.update(worldView);
    this.droppedSprites.update(this.droppedItems, worldView, this.time.now);
    this.gemSprites.update(this.droppedGems, worldView, this.time.now);
    this.background.update(this.time.now, this.tiles.isSkyVisible(worldView));
  }

  /** Shows the player where their body is, doing what that is doing. */
  private moveCharacter(delta: number): void {
    const { x, y, facing, body } = this.player;
    const { velocity, blocked } = body;
    // While flying, the same as what the others make of it
    const onGround = this.player.flying ? velocity.y === 0 : blocked.down;
    this.character.setPosition(x, y);
    // Walking against something gets nowhere, and without a connection everything stands still.
    const stopped = !this.online || (velocity.x < 0 ? blocked.left : blocked.right);
    const velocityX = stopped ? 0 : velocity.x;
    this.character.animate({ facing, velocityX, velocityY: velocity.y, onGround }, delta);
  }

  /** Everything the player does in a frame. */
  private play(delta: number): void {
    if (!this.player.flying) this.leaveClosedBlock();
    const { left, right, up, down, a, d, w, s, space } = this.controls;
    const touch = this.touch?.state;
    const input = {
      left: left.isDown || a.isDown || !!touch?.left,
      right: right.isDown || d.isDown || !!touch?.right,
      jump: up.isDown || w.isDown || space.isDown || !!touch?.jump,
      down: down.isDown || s.isDown || !!touch?.down,
    };
    const jump = this.player.applyInput(input, this.stats);
    if (jump) this.sounds.play('jump');
    if (jump === 'air') this.character.boost();
    if (this.world.restoreBlocks(this.time.now)) this.blockOverlay.drawCracks(this.world);
    // A release during a stutter only arrives after it, so don't count the whole
    // stutter as holding: a single tap would hit twice.
    const heldTime = Math.min(delta, MAX_HELD_TIME);
    this.updateAction(heldTime);
    this.updateHitButton(!!touch?.hit, heldTime);
    if (performance.now() - this.lastMove.time >= MOVE_INTERVAL) this.sendMove();
  }

  /** With what they have equipped, and what their role adds. */
  private get stats(): PlayerStats {
    return addBonuses(this.inventory.stats, this.powers.bonuses);
  }

  /** Makes everything fit what the player may do because of their role. */
  private applyPowers(): void {
    const flying = this.powers.has('moveAnywhere');
    this.player.setFlying(flying);
    this.touch?.showDown(flying);
    this.character.setGhost(this.powers.has('invisible'));
    this.zoom.setLimited(!this.powers.has('zoomOut'));
    this.modMenu.update();
    if (!this.powers.has('addItem')) this.addItemDialog?.close();
    if (!this.powers.has('addGems')) this.addGemsDialog?.close();
    // The server ended it: nobody can trade with someone they can't see.
    if (this.powers.has('invisible')) this.trading.close();
    // Also tells that they joined, on entering
    this.announcePresence();
  }

  /** Sends something to everyone in the world, this player included. Returns whether that worked. */
  private async say(text: string): Promise<boolean> {
    if (this.powers.has('invisible')) {
      this.toast.show("You can't chat while you are invisible.");
      return false;
    }
    try {
      const sent = await this.connection.chat(text);
      if (!sent) this.toast.show('That was too fast. Wait a moment and try again.');
      return sent;
    } catch {
      this.toast.show('No connection. Try again in a moment.');
      return false;
    }
  }

  /** Call when the visit is over, before the game stops. */
  showDeparture(banned: boolean): void {
    if (banned) this.chat.addNotice(this.tag, 'was banned from this world.');
    this.announcePresence(false);
  }

  /** Tells the player in the chat what the others are told about them coming and going. */
  private announcePresence(here = this.online && !this.powers.has('invisible')): void {
    if (here === this.announced) return;
    this.announced = here;
    this.chat.addNotice(this.tag, here ? 'has joined the world.' : 'has left the world.');
  }

  /** Shows whether the player is writing a message, or in a menu or other window. */
  private updateStatus(): void {
    if (!this.online) return;
    // Every window over the game is a dialog.
    const away = document.querySelector('dialog[open]') !== null;
    const status = away ? 'away' : this.chat.isTyping ? 'typing' : null;
    if (status === this.status) return;
    this.showOwnStatus(status);
    this.connection.status(status);
  }

  private showOwnStatus(status: PlayerStatus): void {
    this.status = status;
    this.nameLabel.showStatus(status);
  }

  private openChangeName(): void {
    this.changeNameDialog?.close();
    this.changeNameDialog = new ChangeNameDialog(this.powers.alias, (alias) => this.connection.setAlias(alias));
  }

  private openClearWorld(): void {
    this.clearWorldDialog?.close();
    this.clearWorldDialog = new ClearWorldDialog(this.snapshot.world.name, () => this.connection.clearWorld());
  }

  private openShop(): void {
    this.shopDialog?.close();
    this.shopDialog = new ShopDialog({
      createIcon: (itemId) => createItemIcon(this, itemId),
      getCount: (itemId) => this.inventory.count(itemId),
      getGems: () => this.gems,
      onBuy: async (offerId, amount) => {
        await this.connection.buy(offerId, amount);
        this.sounds.play('pickup');
      },
    });
  }

  private showGems(gems: number): void {
    this.gems = gems;
    this.gemCounter.show(gems);
    this.shopDialog?.update();
    this.addGemsDialog?.update(gems);
  }

  private openAddGems(): void {
    this.addGemsDialog?.close();
    this.addGemsDialog = new AddGemsDialog(this.gems, (amount) => this.connection.addGems(amount));
  }

  private openAddItem(): void {
    this.addItemDialog?.close();
    this.addItemDialog = new AddItemDialog({
      createIcon: (itemId) => createItemIcon(this, itemId),
      find: (query) => this.api.findModItems(query),
      onAdd: (itemId) => {
        if (this.online) this.connection.addItem(itemId);
      },
    });
  }

  /** What the player may do at a tile. */
  private getAccessAt(x: number, y: number): TileAccess {
    return getTileAccess(this.access, this.areaLocks.findCovering(x, y), this.areaLocks.othersHaveAny);
  }

  /** Whether the player can't pass through this block, which is at this tile. */
  private isClosedAt(block: Block, x: number, y: number): boolean {
    return isSolidFor(this.getAccessAt(x, y), block);
  }

  /** The body of the player, in pixels. */
  private get playerArea(): TileArea {
    const { left, right, top, bottom } = this.player.body;
    return { left, right, top, bottom };
  }

  /**
   * Puts the player beside a block they are in but may not pass, like when it was locked just
   * now. They would fall through the ground: nothing collides with the side between two solid tiles.
   * Moderators can be in any block, after flying or when someone builds where they are invisible.
   */
  private leaveClosedBlock(): void {
    const { left, top, width, height, center } = this.player.body;
    const mayBeInAny = this.powers.list.length > 0;
    const isClosed = (block: Block, x: number, y: number) =>
      (block.membersOnly || mayBeInAny) && this.isClosedAt(block, x, y);
    const closed = this.world.findTile(this.playerArea, isClosed);
    if (!closed) return;
    const sides = [closed.x * TILE_SIZE - width, (closed.x + 1) * TILE_SIZE];
    sides.sort((a, b) => Math.abs(a - left) - Math.abs(b - left));
    // They may have sunk into the ground a little already: then on top of that again.
    const floor = (Math.floor(center.y / TILE_SIZE) + 1) * TILE_SIZE;
    const places = [top, floor - height].flatMap((y) => sides.map((x) => ({ x, y })));
    const free = places.find(({ x, y }) => {
      const area = { left: x, right: x + width, top: y, bottom: y + height };
      const inWorld = x >= 0 && area.right <= this.world.width * TILE_SIZE;
      return inWorld && !this.world.findTile(area, (block, tileX, tileY) => this.isClosedAt(block, tileX, tileY));
    });
    const nearest = mayBeInAny ? this.findFreeTile(closed) : undefined;
    this.player.teleport(free ?? standingIn(nearest ?? this.world.spawn));
  }

  /** The nearest tile that the player fits in. */
  private findFreeTile(from: Tile): Tile | undefined {
    let nearest: Tile | undefined;
    let nearestDistance = Infinity;
    for (let y = 0; y < this.world.height; y++) {
      for (let x = 0; x < this.world.width; x++) {
        const distance = Math.hypot(x - from.x, y - from.y);
        const block = this.world.getBlock(x, y);
        if (distance >= nearestDistance || (block && this.isClosedAt(block, x, y))) continue;
        nearest = { x, y };
        nearestDistance = distance;
      }
    }
    return nearest;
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

  /** Hits, or places a block, depending on what is selected in the inventory. */
  private updateAction(heldTime: number): void {
    const reach = getReach(this.player.body);
    const blockId = this.inventoryPanel.selectedBlock;
    const anyDistance = this.powers.has('reachAnywhere');
    const placing = blockId === undefined ? undefined : getBlock(blockId);
    if (!placing || anyDistance) this.blockOverlay.hideReach();
    else this.blockOverlay.drawReach(reach, this.world, placing);

    const action = this.tileInput.poll(heldTime);
    // The wrench is for other players and some blocks only, from any distance.
    if (this.inventoryPanel.isWrenching) {
      if (!action) return;
      this.tileInput.cancel();
      this.wrench(action.tile);
      return;
    }
    if (!action || !(anyDistance || isInArea(reach, action.tile.x, action.tile.y))) return;
    const { tile, isNewPress } = action;

    if (blockId === undefined) {
      const standing = this.standingTile;
      if (isNewPress && tile.x === standing.x && tile.y === standing.y && this.interact()) return;
      this.hit(tile, true);
      this.tileInput.confirm(HIT_DELAY);
    } else if (this.place(tile, blockId)) {
      this.tileInput.confirm(PLACE_DELAY);
    }
  }

  /** Uses the wrench on a tile, if there is something there for it. */
  private wrench({ x, y }: Tile): void {
    const block = this.world.getBlock(x, y);
    block?.onWrench({
      access: this.getAccessAt(x, y),
      tell: (message) => this.toast.show(message),
      manageWorld: () => this.openBlockDialog({ x, y }, () => new LockDialog(this.connection)),
      manageArea: () =>
        this.openBlockDialog(
          { x, y },
          () =>
            new AreaLockDialog(block.name, {
              get: () => this.connection.getAreaLock(x, y),
              change: (change) => this.connection.changeAreaLock(x, y, change),
            }),
        ),
      write: () =>
        this.openBlockDialog(
          { x, y },
          () =>
            new SignDialog(block.name, this.signs.read({ x, y }), (text) => this.connection.write(x, y, text)),
        ),
      manageLock: () =>
        this.openBlockDialog(
          { x, y },
          () =>
            new BlockLockDialog(block.name, !!block.lock?.locked, (locked) => this.connection.lockBlock(x, y, locked)),
        ),
    });
  }

  private openBlockDialog({ x, y }: Tile, create: () => BlockDialog): void {
    this.blockDialog?.close();
    this.blockDialog = create();
    this.blockDialogFor = { x, y, role: this.getAccessAt(x, y).role };
  }

  /**
   * The wrenches beside names and on blocks, for as long as the wrench is selected. Then locked areas
   * also stand out more, like for who is about to place another lock.
   */
  private showLocks(): void {
    const { isWrenching, selectedBlock } = this.inventoryPanel;
    this.remotePlayers.showWrench(isWrenching);
    this.blockWrenches.show(isWrenching ? (x, y) => this.getAccessAt(x, y) : undefined);
    const placing = selectedBlock === undefined ? undefined : getBlock(selectedBlock);
    this.lockedAreas.setFilled(isWrenching || !!placing?.showsLockedAreas);
  }

  /** The tile that the middle of the player is in. */
  private get standingTile(): Tile {
    const { x, y } = this.player.body.center;
    return { x: Math.floor(x / TILE_SIZE), y: Math.floor(y / TILE_SIZE) };
  }

  /** What to show a player standing at a tile: what is written there, or what the block tells by itself. */
  private readTile({ x, y }: Tile): string {
    const age = this.world.getAge(x, y, this.time.now);
    return this.signs.read({ x, y }) || (this.world.getBlock(x, y)?.describe(age) ?? '');
  }

  /** Interacts with the block the player is standing at. Returns false if there is nothing to. */
  private interact(): boolean {
    const { x, y } = this.standingTile;
    const block = this.world.getBlock(x, y);
    if (!block?.interactive || this.time.now < this.interactAt) return false;
    this.tileInput.cancel();
    block.onInteract({ exit: () => this.onLeave() });
    return true;
  }

  /**
   * The on-screen hit button always hits, whatever is selected in the inventory. A new press
   * interacts with what the player is standing at instead, if possible.
   */
  private updateHitButton(held: boolean, heldTime: number): void {
    const isNewPress = held && !this.hitButtonHeld;
    this.hitButtonHeld = held;
    if (isNewPress && this.interact()) return;
    if (!held) {
      this.hitButtonWait = 0;
      return;
    }
    this.hitButtonWait -= heldTime;
    if (this.hitButtonWait > 0) return;
    // It is in front of them already, and they stay free to turn around while holding.
    this.hit(this.tileInFront(), false);
    this.hitButtonWait = HIT_DELAY;
  }

  /**
   * The nearest tile straight ahead, within reach, with another player, or a block or wall
   * to hit. A tile's block goes first, then its wall, before moving one tile further.
   * Without any, it is a player at the same spot, or else the air right in front.
   */
  private tileInFront(): Tile {
    const { body, facing } = this.player;
    const reach = getReach(body);
    const y = Math.floor(body.center.y / TILE_SIZE);
    const end = facing > 0 ? reach.right : reach.left;
    const start = end - facing * (REACH - 1);
    for (let x = start; x !== end + facing; x += facing) {
      if (this.remotePlayers.isAt(x, y)) return { x, y };
      const target = this.world.getHitTarget(x, y);
      // Not the main door, which would be in the way of what is behind it.
      if (target && (target.solid || target.breakable)) return { x, y };
    }
    const own = this.standingTile.x;
    return { x: this.remotePlayers.isAt(own, y) ? own : start, y };
  }

  /**
   * Hits at a tile, whatever is there. `turn` is for a tile that was picked: they face that,
   * also while walking the other way.
   */
  private hit({ x, y }: Tile, turn: boolean): void {
    if (turn) this.player.faceColumn(x);
    this.character.swing(toTileCentre({ x, y }));
    this.sounds.play('swing');
    this.hitWind.blow({ x, y }, this.player, this.player.facing);
    // Past the edge there is nothing for the server to know about.
    if (!this.world.inBounds(x, y)) return;

    // Shown right away. The server does the same, and corrects this if it turned out differently.
    const block = this.world.getHitTarget(x, y);
    const access = this.getAccessAt(x, y);
    if (!block?.solid && this.remotePlayers.isAt(x, y)) {
      this.puff({ x, y });
      this.sounds.play('shove');
    } else if (block && mayHit(access, block, this.powers.has('buildAnywhere'))) {
      this.hitBlock({ x, y });
    } else if (block) {
      this.sounds.play('clank');
      this.toast.show(
        (access.role !== 'visitor' && block.getHitRefusal(access)) || this.getLockedMessage(access),
      );
    }

    const answered = this.expectAnswer({ x, y });
    this.sendMove();
    this.connection.hit(x, y, (tile) => answered(() => tile));
  }

  private hitBlock({ x, y }: Tile): void {
    const result = this.world.hit(x, y, this.stats.hitPower, this.time.now);
    this.showHit({ x, y }, result === 'broken');
    this.sounds.play(result === 'broken' ? 'break' : 'hit');
    if (result === 'broken') this.tiles.refresh(x, y);
    if (result !== 'none') this.blockOverlay.drawCracks(this.world);
  }

  /** Another player hitting at a tile, whatever is there. */
  private showSwing(playerId: number, tile: Tile, facing: 1 | -1): void {
    this.remotePlayers.swing(playerId, toTileCentre(tile));
    const sprite = this.remotePlayers.getSprite(playerId);
    if (sprite) this.hitWind.blow(tile, sprite, facing);
    this.sounds.playFromOther('swing', (tile.x + 0.5) * TILE_SIZE, (tile.y + 0.5) * TILE_SIZE);
  }

  private askDrop(itemId: number): void {
    const hasRoom = () => getDropTile(this.world, this.player.body, this.player.facing) !== undefined;
    const noRoom = 'There is no room in front of you to drop this.';
    if (!hasRoom()) {
      this.toast.show(noRoom);
      return;
    }
    this.openItemDialog(itemId, 'Drop', (count) => {
      // Someone may have built there in the meantime
      if (!hasRoom()) return noRoom;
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
        this.sounds.play('trash');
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

  private getLockedMessage({ owner, covered }: TileAccess): string {
    return `This ${covered ? 'area' : 'world'} belongs to ${owner}. You can't build here.`;
  }

  /** Plays the sound of a player picking something up. Returns where they are, if that is known. */
  private showPickUp(playerId: number): { x: number; y: number } | undefined {
    if (playerId === this.playerId) {
      this.sounds.play('pickup');
      return this.player;
    }
    const sprite = this.remotePlayers.getSprite(playerId);
    if (sprite) this.sounds.playFromOther('pickup', sprite.x, sprite.y);
    return sprite;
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
    const anywhere = this.powers.has('buildAnywhere');
    const access = this.getAccessAt(x, y);
    if (!mayPlace(access, block, anywhere)) {
      const isStranger = access.role === 'visitor' && !anywhere;
      this.toast.show((!isStranger && block.getPlaceRefusal(access, anywhere)) || this.getLockedMessage(access));
      return true;
    }
    if (block.solid && (overlapsTile(this.player.body, x, y) || this.remotePlayers.isAt(x, y))) return false;
    if (this.inventory.count(blockId) === 0 || !this.world.place(x, y, blockId, this.time.now)) return false;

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
        const soundX = (tile.x + 0.5) * TILE_SIZE;
        const soundY = (tile.y + 0.5) * TILE_SIZE;
        if (hit) {
          this.showSwing(playerId, tile, this.remotePlayers.getFacing(playerId));
          const { blockId, wallId } = this.world.getTile(tile.x, tile.y);
          const broken = tile.blockId !== blockId || tile.wallId !== wallId;
          this.showHit(tile, broken);
          this.sounds.playFromOther(broken ? 'break' : 'hit', soundX, soundY);
        } else {
          // Someone else placed something here
          this.remotePlayers.swing(playerId);
          this.puff(tile);
          this.sounds.playFromOther('place', soundX, soundY);
        }
        // Otherwise the answer that is still to come will be newer.
        if (!this.unanswered.has(`${tile.x},${tile.y}`)) this.showTile(tile);
      },
      playerSwung: (playerId, x, y, facing, shoved) => {
        this.showSwing(playerId, { x, y }, facing);
        if (shoved.length === 0) {
          // Something is there, but it didn't change: they aren't allowed to.
          if (this.world.getHitTarget(x, y)) {
            this.sounds.playFromOther('clank', (x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE);
          }
          return;
        }
        this.puff({ x, y });
        if (!shoved.includes(this.playerId)) {
          this.sounds.playFromOther('shove', (x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE);
        } else if (this.online && !this.respawning) {
          this.sounds.play('shove');
          this.player.shove(facing);
        }
      },
      itemDropped: (item, playerId) => {
        this.droppedItems.add(item);
        if (playerId === this.playerId) this.sounds.play('drop');
        else if (playerId !== undefined) this.sounds.playFromOther('drop', item.x, item.y);
      },
      itemPickedUp: (itemId, playerId) => {
        const item = this.droppedItems.remove(itemId);
        const target = this.showPickUp(playerId);
        if (item && target) this.droppedSprites.pickUp(item, target);
      },
      gemsDropped: (gems, merged) => {
        for (const gem of gems) this.droppedGems.add(gem);
        for (const id of merged) {
          const gem = this.droppedGems.remove(id);
          // Into the largest one
          if (gem) this.gemSprites.pickUp(gem, gems[0]);
        }
      },
      gemsPickedUp: (ids, playerId) => {
        const target = this.showPickUp(playerId);
        for (const id of ids) {
          const gem = this.droppedGems.remove(id);
          if (gem && target) this.gemSprites.pickUp(gem, target);
        }
      },
      access: (access) => {
        const sameOwner = access.owner === this.access.owner;
        this.showAccess(access);
        if (sameOwner && access.role === 'builder') this.toast.show(`${access.owner} made you a co-admin!`);
        else if (sameOwner) this.toast.show('You are no longer a co-admin here.');
        else if (access.owner === null) this.toast.show('The world lock is gone. Everyone can build here now.');
        else if (access.role === 'owner') this.toast.show('This world is yours now!');
        else this.toast.show(`${access.owner} locked this world.`);
      },
      areaLock: (x, y, lock) => this.showAreaLock(x, y, lock),
      chat: (id, text) => {
        const isMine = id === this.playerId;
        const tag = isMine ? this.tag : this.remotePlayers.getTag(id);
        if (!tag) return;
        this.chat.addMessage(tag, text);
        if (isMine) {
          this.nameLabel.say(text);
          this.character.talk(text);
        } else this.remotePlayers.say(id, text);
      },
      inventory: (stacks) => this.inventory.update(stacks),
      gems: (gems) => this.showGems(gems),
      tradeAsked: (tradeId, id) => {
        this.trading.ask(tradeId, id);
        this.sounds.play('pickup');
      },
      trade: (state) => this.trading.show(state),
      tradeEnded: (reason) => this.trading.end(reason),
      traded: (players, given) => this.showTraded(players, given),
      powers: (powers) => this.powers.reset(powers),
      playerJoined: (player) => {
        this.remotePlayers.add(player);
        this.chat.addNotice(player, 'has joined the world.');
        this.sounds.play('door');
        this.updateDialogs();
      },
      playerLeft: (id) => {
        const tag = this.remotePlayers.getTag(id);
        if (tag) {
          this.chat.addNotice(tag, 'has left the world.');
          this.sounds.play('door');
        }
        this.remotePlayers.remove(id);
        this.updateDialogs();
      },
      playerTag: (id, tag) => {
        if (id === this.playerId) this.showOwnTag(tag);
        else this.remotePlayers.setTag(id, tag);
        this.updateDialogs();
      },
      playerPulled: (id, by, x, y) => {
        if (id !== this.playerId) {
          // They arrive there with their next move
          this.sounds.playFromOther('pull', x, y);
          return;
        }
        // Someone dead is on their way to the main door.
        if (!this.online || this.respawning) return;
        this.player.teleport({ x, y });
        this.sounds.play('pull');
        this.toast.show(`${by} pulled you.`);
      },
      killed: (by) => {
        if (!this.online || this.respawning) return;
        this.die();
        this.toast.show(`${by} killed you.`);
      },
      blockLocked: (tile) => {
        this.sounds.playFromOther('latch', (tile.x + 0.5) * TILE_SIZE, (tile.y + 0.5) * TILE_SIZE);
        // Otherwise the answer that is still to come will be newer.
        if (!this.unanswered.has(`${tile.x},${tile.y}`)) this.showTile(tile);
      },
      sign: (sign) => this.signs.set(sign),
      worldCleared: () => {
        this.world.clear();
        this.tiles.refreshAll();
        this.blockOverlay.drawCracks(this.world);
        this.droppedItems = new DroppedItems();
        this.droppedSprites.clear();
        this.droppedGems = new DroppedItems();
        this.gemSprites.clear();
        this.sounds.play('break');
        this.toast.show('This world was cleared.');
      },
      playerBanned: (id) => {
        this.sounds.play('ban');
        const sprite = this.remotePlayers.getSprite(id);
        if (sprite) this.hitSmoke.puff(sprite.x, sprite.y, true);
        const tag = this.remotePlayers.getTag(id);
        if (!tag) return;
        this.chat.addNotice(tag, 'was banned from this world.');
        this.toast.show(`${tag.name} was banned from this world.`);
      },
      playerEquipped: (id, equipped) => this.remotePlayers.setEquipped(id, equipped),
      playerStatus: (id, status) => this.remotePlayers.setStatus(id, status),
      playerHurt: (id, died) => {
        this.remotePlayers.hurt(id, died);
        const sprite = this.remotePlayers.getSprite(id);
        if (sprite) this.sounds.playFromOther(died ? 'die' : 'hurt', sprite.x, sprite.y);
      },
      playersMoved: (players) => players.forEach((player) => this.remotePlayers.move(player)),
      friendsChanged: (news) => {
        void this.friends.refresh();
        if (news?.type === 'requested') this.toast.show(`${news.username} sent you a friend request.`);
        else if (news?.type === 'accepted') this.toast.show(`You and ${news.username} are friends now!`);
      },
      friendMoved: (accountId, world) => this.friends.setWorld(accountId, world),
      moveTo: (x, y) => this.player.teleport({ x, y }),
      disconnected: () => this.setOnline(false),
      reconnected: (snapshot) => {
        this.connectionCount++;
        this.unanswered.clear();
        this.showSnapshot(snapshot);
        this.player.teleport(snapshot.you);
        this.setOnline(true);
        // There may have been news while the connection was lost.
        void this.friends.refresh();
      },
    };
  }

  /** What two players gave each other, flying from one to the other. */
  private showTraded(players: [number, number], given: [TradeItem[], TradeItem[]]): void {
    const own = players.indexOf(this.playerId);
    if (own >= 0) this.trading.finish(players[1 - own]);
    const [a, b] = players.map((id) => (id === this.playerId ? this.player : this.remotePlayers.getSprite(id)));
    if (!a || !b) return;
    this.tradedSprites.fly(given[0], a, b);
    this.tradedSprites.fly(given[1], b, a);
    if (own >= 0) this.sounds.play('trade');
    else this.sounds.playFromOther('trade', a.x, a.y);
  }

  /** Makes everything as it is on the server, except where the player is. */
  private showSnapshot(snapshot: WorldSnapshot): void {
    const { world, now, damaged, you, players, inventory, gems, access, areaLocks, powers } = snapshot;
    world.blocks.forEach((blockId, index) => {
      const x = index % world.width;
      const y = Math.floor(index / world.width);
      const tile = { x, y, blockId, wallId: world.walls[index], damage: 0 };
      if (this.world.setTile(tile, this.time.now)) this.tiles.refresh(x, y);
    });
    this.world.setPlants(world.plants, this.time.now - now);
    for (const tile of damaged) this.world.setTile(tile, this.time.now);
    this.blockOverlay.drawCracks(this.world);

    this.droppedItems = new DroppedItems(world.droppedItems);
    this.droppedSprites.clear();
    this.droppedGems = new DroppedItems(world.droppedGems);
    this.gemSprites.clear();
    this.inventory.reset(inventory);
    this.showGems(gems);
    this.powers.reset(powers);
    this.playerId = you.id;
    this.showOwnTag(you);
    // The server knows of none yet.
    this.showOwnStatus(null);
    // Their numbers may be of others now.
    this.trading.close();
    this.playerDialog?.close();
    this.remotePlayers.clear();
    for (const player of players) this.remotePlayers.add(player);
    this.areaLocks.reset(areaLocks);
    this.signs.reset(world.signs);
    this.showAccess(access);
  }

  private showOwnTag(tag: PlayerTag): void {
    this.tag = tag;
    this.nameLabel.showTag(tag);
  }

  /** What the player may do here, and whose name shows that the world is theirs. */
  private showAccess(access: WorldAccess): void {
    this.access = access;
    if (access.owner === null) {
      this.showOwnTag({ ...this.tag, owner: false, coAdmin: false });
      this.remotePlayers.removeOwner();
    }
    this.updateAccess();
  }

  /** A lock for a part of the world that is new or different, or with null, gone. */
  private showAreaLock(x: number, y: number, lock: AreaLockInfo | null): void {
    const before = this.areaLocks.get(x, y);
    this.areaLocks.set(x, y, lock);
    this.updateAccess();
    if (!lock) return;
    if (lock.role === 'owner') {
      this.lockedAreas.highlight(x, y);
      if (!before) this.toast.show('This area is yours now! Use the wrench on the lock to change it.');
    } else if (before && before.role !== lock.role) {
      const isNew = lock.role === 'builder';
      if (isNew) this.lockedAreas.highlight(x, y);
      this.toast.show(isNew ? `${lock.owner} gave you access to their lock!` : `${lock.owner} took away your access.`);
    }
  }

  /** Makes everything fit what the player may do at each tile. */
  private updateAccess(): void {
    // What it is about may no longer be up to this player.
    const about = this.blockDialogFor;
    if (about && this.getAccessAt(about.x, about.y).role !== about.role) this.blockDialog?.close();
    this.tiles.refreshSolid();
    this.showLocks();
    this.updateDialogs();
  }

  /** Call when players came, left, or may do something else now. */
  private updateDialogs(): void {
    this.playerDialog?.updatePowers();
    this.blockDialog?.updatePlayers?.();
  }

  /** Without a connection the player is frozen, as nothing they do would count. */
  private setOnline(online: boolean): void {
    this.online = online;
    this.connectionNotice.show(!online);
    this.announcePresence();
    this.itemDialog?.close();
    this.trading.close();
    this.tileInput.cancel();
    this.blockOverlay.hideReach();
    if (online) this.physics.resume();
    else this.physics.pause();
  }

  /** Lets the blocks the player is touching do their thing. */
  private touchBlocks(): void {
    if (this.respawning || this.player.flying) return;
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
    this.interactAt = this.time.now + ARRIVE_TIME;
  }

  private tileAt(canvasX: number, canvasY: number): Tile {
    const point = this.cameras.main.getWorldPoint(canvasX, canvasY);
    return { x: Math.floor(point.x / TILE_SIZE), y: Math.floor(point.y / TILE_SIZE) };
  }
}
