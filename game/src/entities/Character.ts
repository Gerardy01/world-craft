import Phaser from 'phaser';
import { PLAYER_DIE_TIME, PLAYER_JUMP_SPEED, PLAYER_WALK_SPEED } from '../config';
import {
  BACK_ROOT,
  FAR_BACK_ROOT,
  WORN_CELL,
  WORN_MARGIN,
  WORN_SPRITES,
  type AuraData,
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
  // Over the clothes: what holds it on. The rest of it is behind everything anyway.
  'back',
  'neck',
  'face',
  'hair',
  'hat',
];
/** Where something on the back sits, from the centre of the character. */
const BACK = { x: -3, y: 4 };
const FAR_BACK = { x: 3, y: 4 };
/** Time for one flap of the wings while in the air, and for the extra movement of jumping there, in ms. */
const FLAP_TIME = 300;
const BIG_FLAP_TIME = 280;
/** Time for each frame of an aura, in ms. */
const AURA_FRAME_TIME = 120;
/** From the neck up to right above the mouth, where it starts, in pixels. */
const AURA_HEIGHT = 4;
/** How far it floats up and down, in pixels, and how much it grows when jumping in the air. */
const AURA_FLOAT = 1;
const AURA_GROWTH = 0.18;
/** Instead of the normal head while hurt or dying. */
const HURT_HEAD_FRAME = 6;
/** Only the eyes and mouth of those two heads. */
const FACE_FRAME = 7;
const HURT_FACE_FRAME = 8;
/** Those with the mouth open. */
const TALK_HEAD_FRAME = 9;
const TALK_FACE_FRAME = 10;
/** What is left of the rest of a player who is invisible, for themselves: one shape in this color (from 0 to 1). */
const GHOST_COLOR = { r: 0.92, g: 0.96, b: 1 };
const GHOST_ALPHA = 0.4;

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

/** Talking: time for each letter, and the shortest and longest it takes, in ms. */
const TALK_TIME_PER_LETTER = 60;
const MIN_TALK_TIME = 700;
const MAX_TALK_TIME = 4000;
/** Time for opening and closing the mouth once, in ms. */
const SYLLABLE_TIME = 240;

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
    if (!isWorn(item)) {
      scene.load.image(item.image, item.image);
      continue;
    }
    scene.load.spritesheet(item.image, item.image, cell);
    const { aura } = item;
    if (aura) scene.load.spritesheet(aura.image, aura.image, { frameWidth: aura.width, frameHeight: aura.height });
  }
}

function isWorn(item: EquipmentData): item is WornEquipmentData {
  return item.slot !== 'hand';
}

/** The pixel of a worn sprite's cell that goes where what it is on has its joint. */
function getOrigin(sprite: WornSprite): { x: number; y: number } {
  if (sprite === 'back') return BACK_ROOT;
  if (sprite === 'farBack') return FAR_BACK_ROOT;
  const { origin } = PARTS[sprite === 'behind' ? 'head' : sprite];
  return { x: origin.x + WORN_MARGIN, y: origin.y + WORN_MARGIN };
}

/**
 * How a player looks: separate body parts that are moved by turning them. Only for
 * looking at; `Player` is what walks and collides.
 */
export class Character extends Phaser.GameObjects.Container {
  /** Everything but `ghostFace`. */
  private readonly figure: Phaser.GameObjects.Container;
  /** The eyes and mouth, over a figure that is see-through. Moves with the head. */
  private readonly ghostFace: Phaser.GameObjects.Image;
  private readonly parts = {} as Record<BodyPart, Phaser.GameObjects.Container>;
  /** Everything above the legs. */
  private readonly upper: Phaser.GameObjects.Container;
  /** What is worn around the neck: moves with the body, but is in front of the head, covering the chin. */
  private readonly neckWear: Phaser.GameObjects.Container;
  private held?: Phaser.GameObjects.Image;
  /** The hair behind the player: moves with the head, but behind the whole body. */
  private readonly hairBehind: Phaser.GameObjects.Container;
  /** What is on the back: moves with the body, but behind everything. */
  private readonly backWear: Phaser.GameObjects.Container;
  /** The wing on the far side, behind that. */
  private readonly farBackWear: Phaser.GameObjects.Container;
  /** In front of everything, if the player has one. */
  private aura?: { data: AuraData; picture: Phaser.GameObjects.Image };
  /** Whether what is on the back hangs, instead of flapping. */
  private backHangs = false;
  /** Time left of the strong flap, in ms. */
  private bigFlapTime = 0;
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
  /** Time left of talking, in ms. */
  private talkTime = 0;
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
    this.backWear = scene.add.container();
    this.farBackWear = scene.add.container();
    // The far hand is behind the legs too, so it can't be in `upper`.
    this.figure = scene.add.container(0, 0, [
      this.farBackWear,
      this.backWear,
      this.hairBehind,
      leftHand,
      leftFoot,
      rightFoot,
      this.upper,
    ]);
    this.ghostFace = scene.add.image(0, 0, BODY, FACE_FRAME).setVisible(false);
    this.ghostFace.setOrigin(PARTS.head.origin.x / BODY_CELL, PARTS.head.origin.y / BODY_CELL);
    this.add([this.figure, this.ghostFace]);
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

  /** Shows only the eyes, the mouth, and a see-through shape of the rest. */
  setGhost(ghost: boolean): void {
    if (this.ghostFace.visible === ghost) return;
    this.ghostFace.setVisible(ghost);
    const { figure } = this;
    // Drawn as a whole first: else every part would show through the ones over it.
    const filters = figure.enableFilters().filters?.internal;
    if (!filters) {
      // Without WebGL
      figure.setAlpha(ghost ? GHOST_ALPHA : 1);
      return;
    }
    filters.clear();
    if (!ghost) return;
    const { r, g, b } = GHOST_COLOR;
    // The new red, green, blue and alpha, each from the old ones and a constant
    filters.addColorMatrix().colorMatrix.set([
      0, 0, 0, r, 0,
      0, 0, 0, g, 0,
      0, 0, 0, b, 0,
      0, 0, 0, GHOST_ALPHA, 0,
    ]);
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
    this.backHangs = !!items.find(({ slot }) => slot === 'back')?.hangs;
    this.showAura(items.find(({ aura }) => aura)?.aura);
    const hairline = items.find(({ slot }) => slot === 'hat')?.hidesHairAbove;
    for (const layer of WORN_LAYERS) {
      const item = items.find(({ slot }) => slot === layer);
      if (!item) continue;
      const texture = this.scene.textures.get(item.image);
      for (const [index, sprite] of WORN_SPRITES[layer].entries()) {
        // After the icon
        const frame = index + 1;
        if (!texture.has(String(frame))) continue;
        const picture = this.scene.add.image(0, 0, texture, frame);
        const { width, height } = picture;
        const origin = getOrigin(sprite);
        picture.setOrigin(origin.x / width, origin.y / height);
        if (layer === 'hair' && sprite === 'head' && hairline !== undefined) {
          const top = hairline + WORN_MARGIN;
          picture.setCrop(0, top, width, height - top);
        }
        this.getHolder(layer, sprite).add(picture);
        this.worn.push(picture);
      }
    }
  }

  private showAura(data?: AuraData): void {
    this.aura = undefined;
    if (!data) return;
    const picture = this.scene.add.image(0, 0, data.image, 0);
    picture.setOrigin(data.root.x / data.width, data.root.y / data.height);
    this.figure.add(picture);
    this.worn.push(picture);
    this.aura = { data, picture };
  }

  /** What a worn sprite moves along with. */
  private getHolder(slot: WornEquipmentData['slot'], sprite: WornSprite): Phaser.GameObjects.Container {
    if (sprite === 'behind') return this.hairBehind;
    if (sprite === 'back') return this.backWear;
    if (sprite === 'farBack') return this.farBackWear;
    return slot === 'neck' && sprite === 'body' ? this.neckWear : this.parts[sprite];
  }

  /** Swings the hand, for hitting or placing something. */
  swing(): void {
    // Not starting over all the time when it is asked for faster than this.
    if (this.strike === undefined || this.strike > 0.5) this.strike = 0;
  }

  /** How much higher than normal the name has to be, in pixels, to be above what the player wears. */
  get nameRise(): number {
    return this.aura?.data.raisesName ?? 0;
  }

  /** One strong flap of whatever is on the back, for jumping in the air. */
  flap(): void {
    this.bigFlapTime = BIG_FLAP_TIME;
  }

  /** Moves the mouth for about as long as saying this takes. */
  talk(message: string): void {
    this.talkTime = Phaser.Math.Clamp(message.length * TALK_TIME_PER_LETTER, MIN_TALK_TIME, MAX_TALK_TIME);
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
    this.talkTime = Math.max(this.talkTime - delta, 0);
    this.bigFlapTime = Math.max(this.bigFlapTime - delta, 0);
    if (this.deadTime !== undefined) {
      this.deadTime += delta;
      if (this.deadTime > PLAYER_DIE_TIME + GONE_TIME) this.revive();
    }
    this.pose();
    this.poseFace();
    this.poseHurt();
    this.poseHairBehind();
    this.poseBack();
    this.poseAura();
    this.poseDead(facing);
  }

  /** Keeps the hair behind the player, and the face of a ghost, on the head. Call once that has its pose. */
  private poseHairBehind(): void {
    const { upper, hairBehind, ghostFace } = this;
    const { head } = this.parts;
    // The head is in `upper`, and this isn't.
    const { x, y } = new Phaser.Math.Vector2(head.x, head.y).rotate(upper.rotation).add(upper);
    for (const follower of [hairBehind, ghostFace]) {
      follower.setPosition(x, y);
      follower.rotation = upper.rotation + head.rotation;
    }
  }

  /** Keeps what is on the back there, and moves it. Call once the body has its pose. */
  private poseBack(): void {
    const { upper, backWear, farBackWear } = this;
    const angle = this.backHangs ? this.getCapeAngle() : this.getWingAngle();
    const near = new Phaser.Math.Vector2(BACK.x, BACK.y).rotate(upper.rotation).add(upper);
    backWear.setPosition(near.x, near.y).setRotation(upper.rotation + angle);
    // Spreads the other way, so it also turns the other way
    const far = new Phaser.Math.Vector2(FAR_BACK.x, FAR_BACK.y).rotate(upper.rotation).add(upper);
    farBackWear.setPosition(far.x, far.y).setRotation(upper.rotation - angle);
  }

  /** It follows the head but stays upright, slowly floating, and flares up for jumping in the air. */
  private poseAura(): void {
    if (!this.aura) return;
    const { data, picture } = this.aura;
    picture.setFrame(Math.floor(this.idleTime / AURA_FRAME_TIME) % data.frames, false, false);
    // Which is where the head is
    const { x, y } = this.hairBehind;
    picture.setPosition(x, y - AURA_HEIGHT + Math.sin(this.idleTime / 500) * AURA_FLOAT);
    picture.setScale(1 + Math.sin((this.bigFlapTime / BIG_FLAP_TIME) * Math.PI) * AURA_GROWTH);
  }

  /** How far what hangs from the back is blown away from it: by walking, and more so by falling. */
  private getCapeAngle(): number {
    const { walking, airborne, falling, idleTime, bigFlapTime } = this;
    const blown = Phaser.Math.Linear(walking * 0.6, Phaser.Math.Linear(0.25, 1.25, falling), airborne);
    const flutter = Math.sin(idleTime / 90) * (walking + airborne) * 0.08;
    const sway = Math.sin(idleTime / 600) * 0.04;
    const gust = Math.sin((bigFlapTime / BIG_FLAP_TIME) * Math.PI) * 0.6;
    return blown + flutter + sway + gust;
  }

  private getWingAngle(): number {
    const { airborne, idleTime } = this;
    // Positive is up. Half folded on the ground, and beating in the air.
    const resting = -0.2 + Math.sin(idleTime / 500) * 0.07;
    const beating = Math.sin((idleTime / FLAP_TIME) * Math.PI * 2) * 0.4;
    let angle = Phaser.Math.Linear(resting, beating, airborne);
    if (this.bigFlapTime > 0) {
      // Down hard, then back up
      angle = Math.cos((this.bigFlapTime / BIG_FLAP_TIME) * Math.PI * 2) * 0.75;
    }
    return angle;
  }

  /** The mouth goes up and down while talking, and the head a little along with it. That also shows under a helmet. */
  private poseFace(): void {
    const { head } = this.parts;
    const syllable = (this.talkTime / SYLLABLE_TIME) * Math.PI * 2;
    const talking = this.talkTime > 0;
    const open = talking && Math.sin(syllable) > 0;
    const hurt = this.hurtTime > 0 || this.deadTime !== undefined;
    const [headFrame, faceFrame] = hurt
      ? [HURT_HEAD_FRAME, HURT_FACE_FRAME]
      : open
        ? [TALK_HEAD_FRAME, TALK_FACE_FRAME]
        : [PARTS.head.frame, FACE_FRAME];
    this.pictures.head.setFrame(headFrame, false, false);
    this.ghostFace.setFrame(faceFrame, false, false);
    if (talking) head.rotation -= Math.max(Math.sin(syllable), 0) * 0.07;
  }

  /** On top of the normal pose: flinching, with a red overlay. */
  private poseHurt(): void {
    const { head, leftHand, rightHand } = this.parts;
    const pain = this.hurtTime / HURT_TIME;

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
