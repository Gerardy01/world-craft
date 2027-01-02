import { io, type Socket } from 'socket.io-client';
import {
  type AreaLockChange,
  type AreaLockDetails,
  type ClientEvents,
  type KickReason,
  type Permission,
  type ServerEvents,
  SOCKET_PATH,
  type WorldMembers,
  type WorldSnapshot,
} from './protocol';
import { ApiError, type ApiClient, SignedOutError } from '../api/ApiClient';

/** Time for the server to answer a request to enter, in ms. */
const JOIN_TIMEOUT = 10_000;
/** Same for what the owner of a world asks. */
const ANSWER_TIMEOUT = 5000;
/** Time between tries to connect again: from the first to the longest, in ms. */
const RETRY_DELAY = 500;
const MAX_RETRY_DELAY = 4000;

/** What a world has to respond to. The first ones are as in ServerEvents. */
export type WorldEvents = Omit<ServerEvents, 'kicked'> & {
  /** Nothing the player does arrives any more. Ends with `reconnected`. */
  disconnected(): void;
  reconnected(snapshot: WorldSnapshot): void;
};

/** Why the visit is over without the player having left. */
export type EndReason = KickReason | 'signedOut' | 'failed';

type AnsweringSocket = ReturnType<Socket<ServerEvents, ClientEvents>['timeout']>;

const FORWARDED = [
  'tile',
  'playerSwung',
  'itemDropped',
  'itemPickedUp',
  'gemsDropped',
  'gemsPickedUp',
  'access',
  'areaLock',
  'sign',
  'chat',
  'inventory',
  'gems',
  'tradeAsked',
  'trade',
  'tradeEnded',
  'traded',
  'powers',
  'playerJoined',
  'playerLeft',
  'playerEquipped',
  'playerStatus',
  'playerHurt',
  'playerTag',
  'playerPulled',
  'killed',
  'blockLocked',
  'worldCleared',
  'playerBanned',
  'playersMoved',
  'friendsChanged',
  'friendMoved',
  'moveTo',
] as const satisfies (keyof WorldEvents)[];

/** The live connection to the server while in a world. Connects again by itself when it is lost. */
export class WorldConnection {
  /** Resolves if the visit ends other than by `close`. */
  readonly ended: Promise<EndReason>;

  private readonly api: ApiClient;
  private readonly worldName: string;
  private readonly socket: Socket<ServerEvents, ClientEvents>;
  private listener?: WorldEvents;
  /** What happened before anyone listened, like while the game is still loading. */
  private waiting: ((listener: WorldEvents) => void)[] = [];
  private end!: (reason: EndReason) => void;
  private closed = false;
  /** Whether the server refused the token, and it has not accepted one since. */
  private refused = false;

  /** Enters a world. The server makes it if there is none with this name yet. */
  static async open(
    api: ApiClient,
    worldName: string,
  ): Promise<{ connection: WorldConnection; snapshot: WorldSnapshot }> {
    // Up front, so that being signed out shows as that
    await api.getAccessToken();
    const connection = new WorldConnection(api, worldName);
    try {
      return { connection, snapshot: await connection.enter() };
    } catch (error) {
      connection.close();
      throw error;
    }
  }

  private constructor(api: ApiClient, worldName: string) {
    this.api = api;
    this.worldName = worldName;
    this.ended = new Promise((resolve) => {
      this.end = (reason) => {
        this.close();
        resolve(reason);
      };
    });
    this.socket = io({
      path: SOCKET_PATH,
      transports: ['websocket'],
      autoConnect: false,
      // Another visit needs a connection of its own.
      forceNew: true,
      reconnectionDelay: RETRY_DELAY,
      reconnectionDelayMax: MAX_RETRY_DELAY,
      auth: (send) => {
        api.getAccessToken().then(
          (token) => send({ token }),
          // Refused by the server, and then handled there
          () => send({}),
        );
      },
    });
    for (const event of FORWARDED) {
      const forward = (...args: unknown[]) =>
        this.tell((listener) => (listener[event] as (...args: unknown[]) => void)(...args));
      this.socket.on(event, forward as never);
    }
    this.socket.on('kicked', (reason) => this.end(reason));
  }

  /** Starts passing on what happens, beginning with what already did. */
  listen(listener: WorldEvents): void {
    this.listener = listener;
    for (const happened of this.waiting) happened(listener);
    this.waiting = [];
  }

  move: ClientEvents['move'] = (...args) => {
    this.socket.emit('move', ...args);
  };

  hit: ClientEvents['hit'] = (...args) => {
    this.socket.emit('hit', ...args);
  };

  place: ClientEvents['place'] = (...args) => {
    this.socket.emit('place', ...args);
  };

  equip: ClientEvents['equip'] = (...args) => {
    this.socket.emit('equip', ...args);
  };

  drop: ClientEvents['drop'] = (...args) => {
    this.socket.emit('drop', ...args);
  };

  trash: ClientEvents['trash'] = (...args) => {
    this.socket.emit('trash', ...args);
  };

  hurt: ClientEvents['hurt'] = (...args) => {
    this.socket.emit('hurt', ...args);
  };

  status: ClientEvents['status'] = (...args) => {
    this.socket.emit('status', ...args);
  };

  offer: ClientEvents['offer'] = (...args) => {
    this.socket.emit('offer', ...args);
  };

  acceptTrade: ClientEvents['acceptTrade'] = (...args) => {
    this.socket.emit('acceptTrade', ...args);
  };

  leaveTrade: ClientEvents['leaveTrade'] = (...args) => {
    this.socket.emit('leaveTrade', ...args);
  };

  addItem: ClientEvents['addItem'] = (...args) => {
    this.socket.emit('addItem', ...args);
  };

  /** Returns false if the server didn't pass it on. Throws an ApiError without a connection. */
  chat(text: string): Promise<boolean> {
    return this.ask((socket) => socket.emitWithAck('chat', text));
  }

  /** Brings a player here. Like all below, this throws an ApiError if it can't be done. */
  async pull(playerId: number): Promise<void> {
    if (!(await this.ask((socket) => socket.emitWithAck('pull', playerId)))) throw ApiError.fromCode('WORLD003');
  }

  /** Asks a player to trade, or agrees to it if they asked. */
  async trade(playerId: number): Promise<void> {
    const problem = await this.ask((socket) => socket.emitWithAck('trade', playerId));
    if (problem) throw ApiError.fromCode(problem);
  }

  /** Buys one of SHOP_OFFERS, `amount` times. The player has it by the time this is done. */
  async buy(offerId: string, amount: number): Promise<void> {
    const problem = await this.ask((socket) => socket.emitWithAck('buy', offerId, amount));
    if (problem) throw ApiError.fromCode(problem);
  }

  /** Gives one of MOD_GEMS. */
  async addGems(amount: number): Promise<void> {
    if (!(await this.ask((socket) => socket.emitWithAck('addGems', amount)))) throw ApiError.fromCode('MOD001');
  }

  async kill(playerId: number): Promise<void> {
    if (!(await this.ask((socket) => socket.emitWithAck('kill', playerId)))) throw ApiError.fromCode('WORLD003');
  }

  async lockBlock(x: number, y: number, locked: boolean): Promise<void> {
    const done = await this.ask((socket) => socket.emitWithAck('lockBlock', x, y, locked));
    if (!done) throw ApiError.fromCode('WORLD004');
  }

  /** Changes what is written on a block. */
  async write(x: number, y: number, text: string): Promise<void> {
    if (!(await this.ask((socket) => socket.emitWithAck('write', x, y, text)))) throw ApiError.fromCode('WORLD006');
  }

  /** About a lock for a part of the world. Only for who placed it. */
  async getAreaLock(x: number, y: number): Promise<AreaLockDetails> {
    const details = await this.ask((socket) => socket.emitWithAck('getAreaLock', x, y));
    if (!details) throw ApiError.fromCode('WORLD005');
    return details;
  }

  /** Returns how the lock is afterwards. */
  async changeAreaLock(x: number, y: number, change: AreaLockChange): Promise<AreaLockDetails> {
    const details = await this.ask((socket) => socket.emitWithAck('changeAreaLock', x, y, change));
    if (!details) throw ApiError.fromCode('WORLD005');
    return details;
  }

  async ban(playerId: number): Promise<void> {
    if (!(await this.ask((socket) => socket.emitWithAck('ban', playerId)))) throw ApiError.fromCode('WORLD003');
  }

  async setPower(key: Permission, active: boolean): Promise<void> {
    const done = await this.ask((socket) => socket.emitWithAck('setPower', key, active));
    if (!done) throw ApiError.fromCode('MOD001');
  }

  async setCoAdmin(playerId: number, coAdmin: boolean): Promise<void> {
    const done = await this.ask((socket) => socket.emitWithAck('setCoAdmin', playerId, coAdmin));
    if (!done) throw ApiError.fromCode('WORLD003');
  }

  async removeCoAdmin(name: string): Promise<void> {
    const done = await this.ask((socket) => socket.emitWithAck('removeCoAdmin', name));
    if (!done) throw ApiError.fromCode('WORLD003');
  }

  /** The answer also comes as `powers`. */
  async setAlias(alias: string | null): Promise<void> {
    const done = await this.ask((socket) => socket.emitWithAck('setAlias', alias));
    if (!done) throw ApiError.fromCode('MOD001');
  }

  async clearWorld(): Promise<void> {
    if (!(await this.ask((socket) => socket.emitWithAck('clearWorld')))) throw ApiError.fromCode('MOD001');
  }

  getMembers(): Promise<WorldMembers> {
    return this.ask((socket) => socket.emitWithAck('getMembers'));
  }

  /** Returns how that is afterwards. */
  unban(name: string): Promise<WorldMembers> {
    return this.ask((socket) => socket.emitWithAck('unban', name));
  }

  /** Leaves the world. */
  close(): void {
    this.closed = true;
    this.listener = undefined;
    this.socket.disconnect();
  }

  private async ask<T>(send: (socket: AnsweringSocket) => Promise<T>): Promise<T> {
    // Otherwise it would be sent once there is a connection again
    if (!this.socket.connected) throw ApiError.fromCode('NETWORK');
    try {
      return await send(this.socket.timeout(ANSWER_TIMEOUT));
    } catch {
      throw ApiError.fromCode('NETWORK');
    }
  }

  private tell(happened: (listener: WorldEvents) => void): void {
    if (this.closed) return;
    if (this.listener) happened(this.listener);
    else this.waiting.push(happened);
  }

  /** The first time: any problem is for the player to see. */
  private async enter(): Promise<WorldSnapshot> {
    await new Promise<void>((resolve, reject) => {
      this.socket.on('connect', resolve);
      this.socket.on('connect_error', (error) => {
        // An access token that ran out is renewed once
        if (!isRefused(error) || this.refused) reject(ApiError.fromCode('NETWORK'));
        else this.renewToken().catch(reject);
      });
      this.socket.connect();
    });
    this.refused = false;
    this.socket.off('connect');
    this.socket.off('connect_error');

    const snapshot = await this.join();
    this.socket.on('disconnect', () => this.tell((listener) => listener.disconnected()));
    this.socket.on('connect', () => void this.enterAgain());
    this.socket.on('connect_error', (error) => void this.retry(error));
    return snapshot;
  }

  private async enterAgain(): Promise<void> {
    this.refused = false;
    try {
      const snapshot = await this.join();
      this.tell((listener) => listener.reconnected(snapshot));
    } catch (error) {
      if (this.closed) return;
      // Lost it again, which makes it connect again too
      if (!this.socket.connected) return;
      console.warn('Could not enter the world again', error);
      if (error instanceof ApiError && error.code === 'WORLD002') this.end('banned');
      else if (error instanceof ApiError && error.code !== 'NETWORK') this.end('failed');
      else this.socket.disconnect().connect();
    }
  }

  /** After most errors the socket keeps trying by itself, but not if the server refused it. */
  private async retry(error: Error): Promise<void> {
    if (!isRefused(error)) return;
    // Not over and over at full speed, should a new token be refused as well
    if (this.refused) await delay(MAX_RETRY_DELAY);
    try {
      await this.renewToken();
    } catch (reason) {
      if (reason instanceof SignedOutError) {
        this.end('signedOut');
        return;
      }
      await delay(MAX_RETRY_DELAY);
      if (!this.closed) this.socket.connect();
    }
  }

  private async renewToken(): Promise<void> {
    this.refused = true;
    await this.api.getAccessToken(true);
    if (!this.closed) this.socket.connect();
  }

  private async join(): Promise<WorldSnapshot> {
    const result = await this.socket
      .timeout(JOIN_TIMEOUT)
      .emitWithAck('join', this.worldName)
      .catch(() => {
        throw ApiError.fromCode('NETWORK');
      });
    if (!result.ok) {
      if (result.banTimeLeft === undefined) throw ApiError.fromCode(result.code);
      const minutes = Math.ceil(result.banTimeLeft / 60_000);
      throw new ApiError(
        result.code,
        `You are banned from this world for ${minutes} more ${minutes === 1 ? 'minute' : 'minutes'}.`,
      );
    }
    return result.snapshot;
  }
}

function isRefused(error: Error): boolean {
  return (error as { data?: { code?: string } }).data?.code === 'AUTH002';
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
