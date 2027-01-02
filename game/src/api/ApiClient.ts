import type { ItemQuery } from '../mod/AddItemDialog';
import type { ItemStack, ModItemPage, ModTools, Permission, Power } from '../net/protocol';

export interface Account {
  id: string;
  /** Null until the player has picked one. */
  username: string | null;
  email: string;
}

/** A code that was emailed, and the token to use it with. */
export interface SentCode {
  email: string;
  token: string;
}

/** Another player. */
export interface OtherPlayer {
  /** Of their account. */
  id: string;
  username: string;
}

export interface Friend extends OtherPlayer {
  /** Name of the world they are in, or null if they aren't playing. */
  world: string | null;
}

export interface FriendRequest extends OtherPlayer {
  /** As in JSON: a date in ISO format. */
  expiresAt: string;
}

/** Each with the name of the other player. */
export interface FriendLists {
  friends: Friend[];
  /** Requests for this player to answer. */
  received: FriendRequest[];
  /** Requests of this player that weren't answered yet. */
  sent: FriendRequest[];
}

/** What went wrong with a request. `message` is meant to be shown to the player. */
export class ApiError extends Error {
  /** Code from the server, e.g. 'AUTH003', or 'NETWORK' if it can't be reached. */
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }

  static fromCode(code: string): ApiError {
    return new ApiError(code, MESSAGES[code] ?? DEFAULT_MESSAGE);
  }
}

/** The player has to log in again. */
export class SignedOutError extends ApiError {
  constructor() {
    super('SIGNED_OUT', 'You have been signed out. Please log in again.');
  }
}

const DEFAULT_MESSAGE = 'Something went wrong. Please try again.';

const MESSAGES: Record<string, string> = {
  NETWORK: "Can't reach the server. Please try again.",
  AUTH003: 'Wrong email, username or password.',
  AUTH004: 'That code is wrong or has expired.',
  AUTH005: 'That took too long. Please start again.',
  ACCOUNT001: 'There already is an account with this email.',
  ACCOUNT003: 'This name is already taken.',
  FRIEND001: 'You are friends already.',
  FRIEND002: 'You already sent a request to this player.',
  FRIEND003: 'This player has too many friend requests right now. Try again later.',
  FRIEND004: 'This request has expired or was already answered.',
  FRIEND008: 'You are no longer friends.',
  FRIEND006: 'This player no longer exists.',
  WORLD001: 'A world name can only have letters and numbers, up to 24.',
  WORLD002: 'You are banned from this world for now.',
  WORLD003: 'This player is no longer here.',
  WORLD004: 'This block is no longer here.',
  WORLD006: "You can't write on this any more.",
  WORLD005: "This didn't work. The player may have left, or the lock may be gone.",
  TRADE001: 'This player is trading already. Try again in a moment.',
  TRADE002: "You can't trade while you are invisible.",
  TRADE003: 'That was too fast. Wait a moment before asking again.',
  SHOP001: "You don't have enough gems.",
  SHOP002: "You can't carry more of this.",
  SHOP003: 'That was too fast. Wait a moment and try again.',
  SHOP004: 'The shop no longer sells this. Please reload the page.',
  MOD001: 'You may not do that. Please try again.',
  429: 'Too many tries. Please wait a few minutes.',
};

/** How long to wait for an answer, in ms. */
const TIMEOUT = 15_000;

interface Envelope {
  userMessage?: string;
  schemaErrors?: { message: string }[];
  data?: unknown;
}

/**
 * Talks to the server. Keeps the player signed in: the access token only lasts minutes
 * and is renewed when needed, with a cookie that scripts like this one can't read.
 */
export class ApiClient {
  private accessToken?: string;
  /** Shared by requests that find out at the same time that the token has expired. */
  private refreshing?: Promise<void>;

  /** Continues an earlier visit. Returns undefined if the player isn't signed in. */
  async restoreSession(): Promise<Account | undefined> {
    try {
      return await this.getAccount();
    } catch (error) {
      if (error instanceof SignedOutError) return undefined;
      throw error;
    }
  }

  /** Emails a code to verify with. */
  async login(identifier: string, password: string): Promise<SentCode> {
    return this.startLogin('/login', { identifier, password });
  }

  /** Like `login`, for a new account. */
  async register(email: string, password: string): Promise<SentCode> {
    return this.startLogin('/account', { email, password });
  }

  async resendCode(verificationToken: string): Promise<void> {
    await this.send('POST', '/resend-otp', { verificationToken });
  }

  /** Signs in. */
  async verifyCode(verificationToken: string, code: number): Promise<Account> {
    const data = await this.send<{ accessToken: string }>('POST', '/verify-otp', { verificationToken, code });
    this.accessToken = data.accessToken;
    return this.getAccount();
  }

  /** Emails a code for `resetPassword`, if there is an account with this email. */
  async forgotPassword(email: string): Promise<SentCode> {
    const data = await this.send<{ resetToken: string }>('POST', '/forgot-password', { email });
    return { email: email.trim(), token: data.resetToken };
  }

  /** Changes the password and signs in. */
  async resetPassword(resetToken: string, code: number, newPassword: string): Promise<Account> {
    const data = await this.send<{ accessToken: string }>('POST', '/reset-password', {
      resetToken,
      code,
      newPassword,
    });
    this.accessToken = data.accessToken;
    return this.getAccount();
  }

  async logout(): Promise<void> {
    await this.send('POST', '/logout');
    this.accessToken = undefined;
  }

  async setUsername(username: string): Promise<Account> {
    const data = await this.sendSignedIn<{ account: Account; accessToken: string }>('PATCH', '/account/username', {
      username,
    });
    this.accessToken = data.accessToken;
    return data.account;
  }

  async getFriends(): Promise<FriendLists> {
    return this.sendSignedIn('GET', '/friends');
  }

  /** Asks a player to be friends. Like the ones below, this returns how the lists are afterwards. */
  async requestFriend(username: string): Promise<FriendLists> {
    return this.sendSignedIn('POST', '/friends/request', { username });
  }

  /** `accountId` is of the player who asked. */
  async acceptFriend(accountId: string): Promise<FriendLists> {
    return this.sendSignedIn('POST', '/friends/accept', { accountId });
  }

  async declineFriend(accountId: string): Promise<FriendLists> {
    return this.sendSignedIn('POST', '/friends/decline', { accountId });
  }

  async removeFriend(accountId: string): Promise<FriendLists> {
    return this.sendSignedIn('POST', '/friends/remove', { accountId });
  }

  /** What this player's role allows. The game itself uses the live connection for this. */
  async getModTools(): Promise<ModTools> {
    return this.sendSignedIn('GET', '/mod');
  }

  /** Returns all powers. */
  async setPower(key: Permission, active: boolean): Promise<Power[]> {
    return this.sendSignedIn('POST', '/mod/power', { key, active });
  }

  /** Null for their own name. Returns all powers. */
  async setAlias(alias: string | null): Promise<Power[]> {
    return this.sendSignedIn('POST', '/mod/name', { alias });
  }

  /** Some of the items that moderators can add. The `nextCursor` of it gets the ones after. */
  async findModItems({ search, category, cursor }: ItemQuery): Promise<ModItemPage> {
    const query = new URLSearchParams({ search });
    if (category) query.set('category', category);
    if (cursor !== undefined) query.set('cursor', String(cursor));
    return this.sendSignedIn('GET', `/mod/items?${query}`);
  }

  /** Gives one of MOD_ITEMS. Returns all items of the player. */
  async addItem(itemId: number): Promise<ItemStack[]> {
    return this.sendSignedIn('POST', '/mod/item', { itemId });
  }

  /** Gives one of MOD_GEMS. Returns how many the player has now. */
  async addGems(amount: number): Promise<number> {
    return (await this.sendSignedIn<{ gems: number }>('POST', '/mod/gems', { amount })).gems;
  }

  /** For the live connection. `renew` if the server didn't accept the last one. */
  async getAccessToken(renew = false): Promise<string> {
    if (renew || !this.accessToken) await this.refresh();
    return this.accessToken!;
  }

  private async startLogin(path: string, body: object): Promise<SentCode> {
    const data = await this.send<{ verificationToken: string; email: string }>('POST', path, body);
    return { email: data.email, token: data.verificationToken };
  }

  private async getAccount(): Promise<Account> {
    return this.sendSignedIn<Account>('GET', '/account/me');
  }

  private async sendSignedIn<T>(method: string, path: string, body?: object): Promise<T> {
    if (!this.accessToken) await this.refresh();
    try {
      return await this.send<T>(method, path, body);
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'AUTH002') throw error;
      await this.refresh();
      return this.send<T>(method, path, body);
    }
  }

  private refresh(): Promise<void> {
    this.refreshing ??= this.requestAccessToken().finally(() => {
      this.refreshing = undefined;
    });
    return this.refreshing;
  }

  private async requestAccessToken(): Promise<void> {
    this.accessToken = undefined;
    try {
      const data = await this.send<{ accessToken: string }>('POST', '/token');
      this.accessToken = data.accessToken;
    } catch (error) {
      // No cookie, or one that is no longer valid
      if (error instanceof ApiError && ['AUTH006', 'AUTH007', 'ACCOUNT002'].includes(error.code)) {
        throw new SignedOutError();
      }
      throw error;
    }
  }

  private async send<T>(method: string, path: string, body?: object): Promise<T> {
    const headers: Record<string, string> = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (this.accessToken) headers.Authorization = `Bearer ${this.accessToken}`;

    let response: Response;
    let answer: Envelope;
    try {
      response = await fetch(`/api/v1${path}`, {
        method,
        headers,
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      // Not JSON means that something other than the server answered, like a proxy
      answer = (await response.json()) as Envelope;
    } catch {
      throw ApiError.fromCode('NETWORK');
    }
    if (response.ok) return answer.data as T;

    const code = answer.userMessage || String(response.status);
    throw new ApiError(code, MESSAGES[code] ?? answer.schemaErrors?.[0]?.message ?? DEFAULT_MESSAGE);
  }
}
