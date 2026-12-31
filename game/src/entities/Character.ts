import Phaser from 'phaser';
import { PLAYER_DIE_TIME, PLAYER_JUMP_SPEED, PLAYER_WALK_SPEED } from '../config';
import {
  WORN_CELL,
  WORN_MARGIN,
  WORN_SPRITES,
  type BodyPart,
  type EquipmentData,
  type HeldEquipmentData,
  type WornEquipmentData,
  type WornSprite,
} from '../items/equipmentData';
import { ALL_EQUIPMENT, getEquipment } from '../items/items';

/** All body parts next to each other, each in the top left of a cell of this size in pixels. */
const BODY = 'character.png';
const BODY_CELL = 32;
/**
 * The body parts, from back to front, for a character facing right. `x` and `y` are the
 * joint a part turns around, from the centre of the character (its feet are half a tile
 * below that). `frame` is the cell a part is in, and `origin` where that joint is in there, in pixels.
 */
const PARTS = {
  leftHand: { frame: 0, x: 4, y: 2, origin: { x: 2.5, y: 1 } },
  leftFoot: { frame: 1, x: 2, y: 10, origin: { x: 2.5, y: 0 } },
  rightFoot: { frame: 2, x: -2, y: 10, origin: { x: 2.5, y: 0 } },
  body: { frame: 3, x: 0, y: 11, origin: { x: 5, y: 11 } },
  head: { frame: 4, x: 0, y: 3, origin: { x: 13, y: 21 } },
  rightHand: { frame: 5, x: -4, y: 2, origin: { x: 2.5, y: 1 } },
} as const satisfies Record<BodyPart, unknown>;
/** What is worn, from the bottom layer to the top one. */
const WORN_LAYERS: readonly WornEquipmentData['slot'][] = [
  'pants',
  'shoes',
  'clothes',
  'neck',
  'face',
  'hair',
  'hat',
];
/** Instead of the normal head while hurt or dying. */
const HURT_HEAD_FRAME = 6;

/** From the shoulder to where a hand holds something, in pixels. */
const ARM_LENGTH = 6;
const LEG_LENGTH = 6;
/** Turns what is held, so that it points straight ahead while the arm hangs down. Angles are in radians; negative is forward for an arm. */
const HELD_ANGLE = 0.8;
/** How far the character gets with a step of each foot, in pixels. */
const STRIDE = 48;
/** The furthest a leg turns while walking. */
const LEG_SWING = 0.8;
/** How quickly it goes from one pose to another, in ms. */
const BLEND_TIME = 50;
/** A hit with the hand: how long it takes in total, in ms, and the part of that going down. */
const STRIKE_TIME = 200;
const STRIKE_DOWN = 0.4;
const ARM_RAISED = -2.5;
const ARM_STRUCK = -0.5;

/** How long getting hurt shows, in ms. */
const HURT_TIME = 400;
/** The red over the character, right after getting hurt. It fades from there. */
const HURT_COLOR = Phaser.Display.Color.ValueToColor(0xff4040);
const NO_TINT = Phaser.Display.Color.ValueToColor(0xffffff);
/** Dying: when it has fallen on its back, and when it starts to fade, as parts of the whole. */
const FALLEN = 0.45;
const FADING = 0.65;
/** How high it hops while falling over, and where it ends up lying, in pixels. */
const DIE_HOP = 14;
const LYING_DROP = 4;
/** Then it stays hidden for this long, in ms, unless `revive` is called: another player still has to arrive at the door. */
const GONE_TIME = 250;

/** What a character is doing. */
export interface Motion {
  facing: 1 | -1;
  /** In pixels per second. */
  velocityX: number;
  velocityY: number;
  onGround: boolean;
}

/** Loads the images of the character and what it can hold. Call from a scene's `preload`. */
export function loadCharacter(scene: Phaser.Scene): void {
  scene.load.spritesheet(BODY, BODY, { frameWidth: BODY_CELL, frameHeight: BODY_CELL });
  const cell = { frameWidth: WORN_CELL.width, frameHeight: WORN_CELL.height };
  for (const item of ALL_EQUIPMENT) {
    if (isWorn(item)) scene.load.spritesheet(item.image, item.image, cell);
    else scene.load.image(item.image, item.image);
  }
}

function isWorn(item: EquipmentData): item is WornEquipmentData {
  return item.slot !== 'hand';
}

/**
 * How a player looks: separate body parts that are moved by turning them. Only for
 * looking at; `Player` is what walks and collides.
 */
export class Character extends Phaser.GameObjects.Container {
  private readonly parts = {} as Record<BodyPart, Phaser.GameObjects.Container>;
  /** Everything above the legs. */
  private readonly upper: Phaser.GameObjects.Container;
  /** What is worn around the neck: moves with the body, but is in front of the head, covering the chin. */
  private readonly neckWear: Phaser.GameObjects.Container;
  private held?: Phaser.GameObjects.Image;
  /** The hair behind the player: moves with the head, but behind the whole body. */
  private readonly hairBehind: Phaser.GameObjects.Container;
  /** Pictures of what is worn, on top of those of the body parts. */
  private worn: Phaser.GameObjects.Image[] = [];
  /** Ids of the items that are shown. */
  private equipped = '';

  /** How far along the current pair of steps it is, in radians. */
  private stepPhase = 0;
  /** From 0 (standing) to 1 (at full speed). */
  private walking = 0;
  /** From 0 (on the ground) to 1 (in the air). */
  private airborne = 0;
  /** From 0 (going up at full speed) to 1 (falling). */
  private falling = 0;
  private idleTime = 0;
  /** From 0 to 1, or undefined if it isn't hitting. */
  private strike?: number;
  /** Time left of showing that it got hurt, in ms. */
  private hurtTime = 0;
  /** Time since it died, in ms, or undefined if it is alive. */
  private deadTime?: number;
  private readonly pictures = {} as Record<BodyPart, Phaser.GameObjects.Image>;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    scene.add.existing(this);
    this.upper = scene.add.container();
    for (const name of Object.keys(PARTS) as BodyPart[]) this.parts[name] = this.createPart(name);
    const { leftHand, leftFoot, rightFoot, body, head, rightHand } = this.parts;
    this.neckWear = scene.add.container(PARTS.body.x, PARTS.body.y);
    this.upper.add([body, head, this.neckWear, rightHand]);
    this.hairBehind = scene.add.container();
    // The far hand is behind the legs too, so it can't be in `upper`.
    this.add([this.hairBehind, leftHand, leftFoot, rightFoot, this.upper]);
  }

  /** Shows what the player has equipped, by item id. */
  setEquipped(itemIds: readonly number[]): void {
    // This is asked for with every change of the inventory.
    const equipped = itemIds.join();
    if (equipped === this.equipped) return;
    this.equipped = equipped;
    const items = itemIds.map(getEquipment).filter((item) => item !== undefined);
    this.hold(items.find((item) => item.slot === 'hand'));
    this.wear(items.filter(isWorn));
  }

  private hold(item?: HeldEquipmentData): void {
    this.held?.destroy();
    this.held = undefined;
    if (!item) return;
    this.held = this.scene.add.image(0, ARM_LENGTH, item.image).setName(item.name).setRotation(HELD_ANGLE);
    this.held.setOrigin(item.grip.x / this.held.width, item.grip.y / this.held.height);
    // Behind the hand
    this.parts.rightHand.addAt(this.held, 0);
  }

  private wear(items: readonly WornEquipmentData[]): void {
    for (const picture of this.worn) picture.destroy();
    this.worn = [];
    const hairline = items.find(({ slot }) => slot === 'hat')?.hidesHairAbove;
    for (const layer of WORN_LAYERS) {
      const item = items.find(({ slot }) => slot === layer);
      if (!item) continue;
      const texture = this.scene.textures.get(item.image);
      for (const [index, sprite] of WORN_SPRITES[layer].entries()) {
        // After the icon
        const frame = index + 1;
        if (!texture.has(String(frame))) continue;
        const { origin } = PARTS[sprite === 'behind' ? 'head' : sprite];
        const picture = this.scene.add.image(0, 0, texture, frame);
        const { width, height } = picture;
        picture.setOrigin((origin.x + WORN_MARGIN) / width, (origin.y + WORN_MARGIN) / height);
        if (layer === 'hair' && sprite === 'head' && hairline !== undefined) {
          const top = hairline + WORN_MARGIN;
          picture.setCrop(0, top, width, height - top);
        }
        this.getHolder(layer, sprite).add(picture);
        this.worn.push(picture);
      }
    }
  }

  /** What a worn sprite moves along with. */
  private getHolder(slot: WornEquipmentData['slot'], sprite: WornSprite): Phaser.GameObjects.Container {
    if (sprite === 'behind') return this.hairBehind;
    return slot === 'neck' && sprite === 'body' ? this.neckWear : this.parts[sprite];
  }

  /** Swings the hand, for hitting or placing something. */
  swing(): void {
    // Not starting over all the time when it is asked for faster than this.
    if (this.strike === undefined || this.strike > 0.5) this.strike = 0;
  }

  hurt(): void {
    this.hurtTime = HURT_TIME;
  }

  /** Falls over and fades away, within PLAYER_DIE_TIME. */
  die(): void {
    this.deadTime = 0;
    this.strike = undefined;
    this.hurt();
  }

  /** Alive and well again. */
  revive(): void {
    this.deadTime = undefined;
    this.hurtTime = 0;
  }

  /** Call every frame, after putting it in its position. `delta` is in ms. */
  animate({ facing, velocityX, velocityY, onGround }: Motion, delta: number): void {
    this.setScale(facing, 1);
    const speed = Math.min(Math.abs(velocityX) / PLAYER_WALK_SPEED, 1);
    const blend = 1 - Math.exp(-delta / BLEND_TIME);
    this.walking += ((onGround ? speed : 0) - this.walking) * blend;
    this.airborne += (Number(!onGround) - this.airborne) * blend;
    const falling = Phaser.Math.Clamp(velocityY / PLAYER_JUMP_SPEED + 0.5, 0, 1);
    this.falling += (falling - this.falling) * blend;
    // Standing still, the next walk starts with the feet together.
    if (speed === 0 && this.walking < 0.01) this.stepPhase = 0;
    this.stepPhase += (((Math.abs(velocityX) * delta) / 1000) * Math.PI * 2) / STRIDE;
    this.idleTime += delta;
    if (this.strike !== undefined) {
      this.strike += delta / STRIKE_TIME;
      if (this.strike >= 1) this.strike = undefined;
    }
    this.hurtTime = Math.max(this.hurtTime - delta, 0);
    if (this.deadTime !== undefined) {
      this.deadTime += delta;
      if (this.deadTime > PLAYER_DIE_TIME + GONE_TIME) this.revive();
    }
    this.pose();
    this.poseHurt();
    this.poseHairBehind();
    this.poseDead(facing);
  }

  /** Keeps the hair behind the player on the head. Call once that has its pose. */
  private poseHairBehind(): void {
    const { upper, hairBehind } = this;
    const { head } = this.parts;
    // The head is in `upper`, and this isn't.
    const { x, y } = new Phaser.Math.Vector2(head.x, head.y).rotate(upper.rotation).add(upper);
    hairBehind.setPosition(x, y);
    hairBehind.rotation = upper.rotation + head.rotation;
  }

  /** On top of the normal pose: flinching, with a red overlay. */
  private poseHurt(): void {
    const { head, leftHand, rightHand } = this.parts;
    const dead = this.deadTime !== undefined;
    const pain = this.hurtTime / HURT_TIME;
    this.pictures.head.setFrame(pain > 0 || dead ? HURT_HEAD_FRAME : PARTS.head.frame, false, false);

    const { r, g, b } = Phaser.Display.Color.Interpolate.ColorWithColor(NO_TINT, HURT_COLOR, 1, pain);
    const tint = Phaser.Display.Color.GetColor(r, g, b);
    for (const picture of [...Object.values(this.pictures), ...this.worn]) picture.setTint(tint);
    this.held?.setTint(tint);

    // Bent backwards with the arms thrown out, and shaking.
    this.upper.rotation -= pain * 0.25;
    this.upper.x -= pain * 2 - Math.sin(this.hurtTime / 18) * pain;
    head.rotation -= pain * 0.2;
    if (this.strike === undefined) rightHand.rotation -= pain * 1.2;
    leftHand.rotation += pain * 1.2;
  }

  /** On top of that: falling on its back and fading away. */
  private poseDead(facing: 1 | -1): void {
    const progress = Math.min((this.deadTime ?? 0) / PLAYER_DIE_TIME, 1);
    const fallen = Math.min(progress / FALLEN, 1);
    this.rotation = (-facing * fallen * Math.PI) / 2;
    this.y += fallen * LYING_DROP - Math.sin(fallen * Math.PI) * DIE_HOP;
    this.alpha = 1 - Phaser.Math.Clamp((progress - FADING) / (1 - FADING), 0, 1);
  }

  private pose(): void {
    const { leftHand, leftFoot, rightFoot, head, rightHand } = this.parts;
    const { walking, airborne, falling } = this;
    const step = Math.sin(this.stepPhase) * walking;
    const breath = Math.sin(this.idleTime / 450) * (1 - walking) * (1 - airborne);

    rightFoot.rotation = step * LEG_SWING - airborne * 0.5;
    leftFoot.rotation = -step * LEG_SWING + airborne * 0.4;
    // Legs that are apart don't reach as far down, so the rest comes down with them.
    const drop = LEG_LENGTH * (1 - Math.cos(step * LEG_SWING));
    for (const name of ['leftFoot', 'rightFoot'] as const) this.parts[name].y = PARTS[name].y + drop;
    this.upper.y = drop;
    leftHand.y = PARTS.leftHand.y + drop;

    // The arms go against the legs, and up while falling.
    const raise = airborne * Phaser.Math.Linear(0.5, 2.1, falling);
    leftHand.rotation = step * 0.9 + raise + breath * 0.05;
    // Something in the hand is swung around less.
    const relaxed = this.held
      ? -step * 0.4 - raise * 0.4
      : -step * 0.9 - raise;
    rightHand.rotation = relaxed - breath * 0.05;

    let lean = walking * 0.06;
    if (this.strike !== undefined) {
      const down = this.strike / STRIKE_DOWN;
      const back = (this.strike - STRIKE_DOWN) / (1 - STRIKE_DOWN);
      rightHand.rotation =
        down < 1
          ? Phaser.Math.Linear(ARM_RAISED, ARM_STRUCK, down * down)
          : Phaser.Math.Linear(ARM_STRUCK, relaxed, back);
      lean += 0.1 * (down < 1 ? down : 1 - back);
    }
    // Around the hips instead of the centre of the character.
    this.upper.rotation = lean;
    this.upper.x = Math.sin(lean) * PARTS.body.y;

    head.rotation = airborne * Phaser.Math.Linear(-0.12, 0.1, falling) - lean / 2;
    head.y = PARTS.head.y + breath * 0.4;
  }

  /** A part is a container at the joint, so that turning it takes along what it holds. */
  private createPart(name: BodyPart): Phaser.GameObjects.Container {
    const { frame, x, y, origin } = PARTS[name];
    const picture = this.scene.add.image(0, 0, BODY, frame);
    picture.setOrigin(origin.x / picture.width, origin.y / picture.height);
    this.pictures[name] = picture;
    return this.scene.add.container(x, y, picture);
  }
}
