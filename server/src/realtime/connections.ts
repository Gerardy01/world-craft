import type { Server as HttpServer } from 'http';
import { type ExtendedError, Server } from 'socket.io';
import { isPermission } from '@/config/permissions';
import { type ClientEvents, type JoinResult, type ServerEvents, SOCKET_PATH } from '@/game/protocol';
import type { AccessTokenBody } from '@/interfaces/IAuth';
import { jwtProvider } from '@/provider';
import { TokenBucket } from '@/realtime/limits';
import type { PlayerSocket } from '@/realtime/WorldRoom';
import type { Visit, WorldServer } from '@/realtime/WorldServer';
import { AreaLockChangeSchema } from '@/schema/areaLock.schema';
import { UsernameSchema } from '@/schema/account.schema';
import { ChatTextSchema } from '@/schema/chat.schema';
import { SignTextSchema } from '@/schema/sign.schema';
import { WorldNameSchema } from '@/schema/world.schema';

type LiveServer = Server<ClientEvents, ServerEvents>;

/** Accepts live connections on the same port as the API. */
export function acceptConnections(httpServer: HttpServer, worldServer: WorldServer): LiveServer {
  const io: LiveServer = new Server(httpServer, {
    path: SOCKET_PATH,
    // Without the older ways of connecting, which need more requests
    transports: ['websocket'],
    serveClient: false,
    // Players only send small messages, in bytes
    maxHttpBufferSize: 10_000,
    // Notices within 20 seconds that a phone is gone
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });

  io.on('connection', (socket) => {
    const account = readAccount(socket);
    if (account) handlePlayer(socket, account, worldServer);
    else socket.disconnect();
  });
  io.use((socket, next) => {
    if (readAccount(socket)) return next();
    const error: ExtendedError = new Error('Invalid or expired token');
    error.data = { code: 'AUTH002' };
    return next(error);
  });
  return io;
}

function readAccount(socket: PlayerSocket): { accountId: string; username: string } | undefined {
  const token: unknown = socket.handshake.auth.token;
  const body = typeof token === 'string' ? jwtProvider.verify<AccessTokenBody>(token) : undefined;
  if (body?.type !== 'access' || !body.accountId || !body.username) return undefined;
  return { accountId: body.accountId, username: body.username };
}

function isCount(value: unknown): boolean {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

/** Whatever arrives here can be anything: the types only hold for our own game. */
function handlePlayer(
  socket: PlayerSocket,
  account: { accountId: string; username: string },
  worldServer: WorldServer
): void {
  let visit: Visit | undefined;
  const moves = new TokenBucket(60, 120);

  const join = async (worldName: unknown): Promise<JoinResult> => {
    const name = WorldNameSchema.safeParse(worldName);
    if (!name.success) return { ok: false, code: 'WORLD001' };
    if (!worldServer.mayJoin(account.accountId)) return { ok: false, code: '429' };
    const joined = await worldServer.join(account, name.data, socket);
    if (!joined) return { ok: false, code: '500' };
    // The game explains this one, with the time
    if ('banTimeLeft' in joined) return { ok: false, code: 'WORLD002', banTimeLeft: joined.banTimeLeft };
    visit = joined.visit;
    return { ok: true, snapshot: joined.snapshot };
  };

  socket.on('join', (worldName, done) => {
    if (typeof done !== 'function') return;
    join(worldName)
      .catch((error: unknown): JoinResult => {
        console.error('Could not let a player in', error);
        return { ok: false, code: '500' };
      })
      .then((result) => {
        done(result);
        // They may be standing on something
        if (result.ok && visit) visit.room.pickUpItems(visit.player);
      });
  });

  socket.on('move', (x, y, facing) => {
    if (!visit || !Number.isFinite(x) || !Number.isFinite(y) || (facing !== 1 && facing !== -1)) return;
    if (moves.take()) visit.room.move(visit.player, x, y, facing);
  });

  socket.on('hit', (x, y, done) => {
    if (!visit || !Number.isInteger(x) || !Number.isInteger(y) || typeof done !== 'function') return;
    done(visit.room.hit(visit.player, x, y));
  });

  socket.on('place', (x, y, blockId, done) => {
    if (!visit || !Number.isInteger(x) || !Number.isInteger(y) || typeof done !== 'function') return;
    const tile = visit.room.place(visit.player, x, y, blockId);
    done({ tile, inventory: visit.player.inventory.stacks });
  });

  socket.on('equip', (itemId, equipped) => {
    if (typeof equipped === 'boolean') visit?.room.equip(visit.player, itemId, equipped);
  });

  socket.on('drop', (itemId, count) => {
    if (isCount(count)) visit?.room.drop(visit.player, itemId, count);
  });

  socket.on('trash', (itemId, count) => {
    if (isCount(count)) visit?.room.trash(visit.player, itemId, count);
  });

  socket.on('hurt', (died) => {
    if (typeof died === 'boolean') visit?.room.hurt(visit.player, died);
  });

  socket.on('chat', (text, done) => {
    if (!visit || typeof done !== 'function') return;
    const message = ChatTextSchema.safeParse(text);
    done(message.success && visit.room.chat(visit.player, message.data));
  });

  socket.on('status', (status) => {
    if (status === 'typing' || status === 'away' || status === null) visit?.room.setStatus(visit.player, status);
  });

  socket.on('trade', (playerId, done) => {
    if (visit && typeof done === 'function') done(visit.room.trade(visit.player, playerId));
  });

  socket.on('offer', (itemId, count) => {
    if (Number.isInteger(itemId) && (count === 0 || isCount(count))) visit?.room.trades.offer(visit.player, itemId, count);
  });

  socket.on('acceptTrade', (version) => visit?.room.trades.accept(visit.player, version));

  socket.on('leaveTrade', (tradeId) => visit?.room.trades.leave(visit.player, tradeId));

  socket.on('buy', (offerId, amount, done) => {
    if (!visit || !isCount(amount) || typeof done !== 'function') return;
    done(visit.room.buy(visit.player, offerId, amount));
  });

  socket.on('addGems', (amount, done) => {
    if (visit && typeof done === 'function') done(visit.room.addGems(visit.player, amount));
  });

  socket.on('addItem', (itemId) => visit?.room.addItem(visit.player, itemId));

  socket.on('setPower', (key, active, done) => {
    if (!visit || typeof active !== 'boolean' || typeof done !== 'function') return;
    done(isPermission(key) && worldServer.setPower(visit, key, active));
  });

  socket.on('setAlias', (alias, done) => {
    if (!visit || typeof done !== 'function') return;
    const name = UsernameSchema.nullable().safeParse(alias);
    done(name.success && visit.room.setAlias(visit.player, name.data));
  });

  socket.on('clearWorld', (done) => {
    if (visit && typeof done === 'function') done(visit.room.clear(visit.player));
  });

  socket.on('pull', (playerId, done) => {
    if (visit && typeof done === 'function') done(visit.room.pull(visit.player, playerId));
  });

  socket.on('kill', (playerId, done) => {
    if (visit && typeof done === 'function') done(visit.room.kill(visit.player, playerId));
  });

  socket.on('lockBlock', (x, y, locked, done) => {
    if (!visit || !Number.isInteger(x) || !Number.isInteger(y)) return;
    if (typeof locked === 'boolean' && typeof done === 'function') done(visit.room.lockBlock(visit.player, x, y, locked));
  });

  socket.on('write', (x, y, text, done) => {
    if (!visit || !Number.isInteger(x) || !Number.isInteger(y) || typeof done !== 'function') return;
    const parsed = SignTextSchema.safeParse(text);
    done(parsed.success && visit.room.write(visit.player, x, y, parsed.data));
  });

  socket.on('getAreaLock', (x, y, done) => {
    if (!visit || !Number.isInteger(x) || !Number.isInteger(y) || typeof done !== 'function') return;
    done(visit.room.getAreaLock(visit.player, x, y));
  });

  socket.on('changeAreaLock', (x, y, change, done) => {
    if (!visit || !Number.isInteger(x) || !Number.isInteger(y) || typeof done !== 'function') return;
    const parsed = AreaLockChangeSchema.safeParse(change);
    done(parsed.success ? visit.room.changeAreaLock(visit.player, x, y, parsed.data) : null);
  });

  socket.on('ban', (playerId, done) => {
    if (visit && typeof done === 'function') done(worldServer.ban(visit, playerId));
  });

  socket.on('setCoAdmin', (playerId, coAdmin, done) => {
    if (!visit || typeof coAdmin !== 'boolean' || typeof done !== 'function') return;
    done(visit.room.setCoAdmin(visit.player, playerId, coAdmin));
  });

  socket.on('removeCoAdmin', (name, done) => {
    if (visit && typeof done === 'function') done(visit.room.removeCoAdmin(visit.player, name));
  });

  socket.on('getMembers', (done) => {
    if (visit && typeof done === 'function') done(visit.room.getMembers(visit.player));
  });

  socket.on('unban', (name, done) => {
    if (visit && typeof done === 'function') done(visit.room.unban(visit.player, name));
  });

  socket.on('disconnect', (reason) => {
    if (visit) worldServer.leave(visit, reason !== 'client namespace disconnect');
    visit = undefined;
  });
}
