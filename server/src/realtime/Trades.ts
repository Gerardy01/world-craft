import { MAX_ITEM_COUNT, TRADE_SLOTS } from '@/game/config';
import type { TradeEndReason, TradeItem, TradeState } from '@/game/protocol';
import type { RoomPlayer } from '@/realtime/WorldRoom';

/** How long a player has to answer someone who wants to trade, in ms */
const ANSWER_TIME = 30_000;
/** Same to confirm a trade after the other did, who no longer sees it */
const CONFIRM_TIME = 60_000;

/** A player in a trade, with what they offer */
export interface TradeParty {
  player: RoomPlayer;
  items: TradeItem[];
  accepted: boolean;
}

interface Trade {
  id: number;
  /** First the one who asked */
  parties: [TradeParty, TradeParty];
  /** Runs until the second one answers */
  waiting?: NodeJS.Timeout;
  /** Runs from when one of them confirmed */
  confirming?: NodeJS.Timeout;
  stage: TradeState['stage'];
  version: number;
  /** See TradeState */
  full: { itemId: number; player: RoomPlayer } | null;
}

/** The trades between players in a world. A player can only be in one at a time, also while it isn't answered yet. */
export class Trades {
  private byPlayer = new Map<RoomPlayer, Trade>();
  private nextId = 1;

  /** `onDone` has to exchange what both offer, right away */
  constructor(private onDone: (a: TradeParty, b: TradeParty) => void) {}

  /** Asks a player to trade, or agrees to it if they asked. Returns a code of what is wrong, or null. */
  start(player: RoomPlayer, other: RoomPlayer): string | null {
    const current = this.byPlayer.get(player);
    if (current?.waiting && current.parties[0].player === other) {
      clearTimeout(current.waiting);
      current.waiting = undefined;
      this.tell(current);
      return null;
    }
    if (this.byPlayer.has(other)) return 'TRADE001';
    if (!player.tradeRequests.take()) return 'TRADE003';
    // Rather than someone else, who asked them, or a trade they no longer see
    if (current) this.leave(player, current.id);

    const trade: Trade = {
      id: this.nextId++,
      parties: [
        { player, items: [], accepted: false },
        { player: other, items: [], accepted: false },
      ],
      waiting: setTimeout(() => this.end(trade, 'noAnswer'), ANSWER_TIME),
      stage: 'offering',
      version: 1,
      full: null,
    };
    this.byPlayer.set(player, trade);
    this.byPlayer.set(other, trade);
    other.socket.emit('tradeAsked', trade.id, player.id);
    this.tell(trade);
    return null;
  }

  /** Changes how many of an item the player offers */
  offer(player: RoomPlayer, itemId: number, count: number): void {
    const trade = this.findJoined(player);
    if (!trade) return;
    const own = getSides(trade, player)[0];
    const index = own.items.findIndex((item) => item.itemId === itemId);
    const fits = count === 0 || index >= 0 || own.items.length < TRADE_SLOTS;
    if (trade.stage === 'offering' && fits && count <= player.inventory.count(itemId) && player.changes.take()) {
      if (count === 0) own.items = own.items.filter((item) => item.itemId !== itemId);
      else if (index >= 0) own.items[index] = { itemId, count };
      else own.items.push({ itemId, count });
      this.startOver(trade, null);
    }
    this.tell(trade);
  }

  /** Accepts what is offered, or confirms it once both did. `version` is that of what the player saw. */
  accept(player: RoomPlayer, version: number): void {
    const trade = this.findJoined(player);
    if (!trade || trade.version !== version || trade.parties.every(({ items }) => items.length === 0)) return;
    const own = getSides(trade, player)[0];
    if (own.accepted) return;
    own.accepted = true;
    if (trade.parties.every(({ accepted }) => accepted)) this.goOn(trade);
    else {
      if (trade.stage === 'confirming') trade.confirming = setTimeout(() => this.end(trade, 'tooLate'), CONFIRM_TIME);
      this.tell(trade);
    }
  }

  /** For a player who cancels or declines */
  leave(player: RoomPlayer, tradeId: number): void {
    const trade = this.byPlayer.get(player);
    if (trade?.id !== tradeId) return;
    this.stop(player, trade.waiting && trade.parties[1].player === player ? 'declined' : 'cancelled');
  }

  /** Ends the trade of a player, if any, telling only the other one */
  stop(player: RoomPlayer, reason: TradeEndReason): void {
    const trade = this.byPlayer.get(player);
    if (trade) this.end(trade, reason, player);
  }

  /** To confirming, or after that to the exchange itself. Players may have used or got items in the meantime. */
  private goOn(trade: Trade): void {
    const [a, b] = trade.parties;
    const hasAll = ({ player, items }: TradeParty) =>
      items.every(({ itemId, count }) => player.inventory.count(itemId) >= count);
    if (!hasAll(a) || !hasAll(b)) {
      this.end(trade, 'changed');
      return;
    }
    const full = findFull(a, b) ?? findFull(b, a);
    if (full || trade.stage === 'offering') {
      this.startOver(trade, full);
      if (!full) trade.stage = 'confirming';
      this.tell(trade);
      return;
    }
    this.remove(trade);
    this.onDone(a, b);
  }

  /** Back to what is offered, which nobody accepted yet */
  private startOver(trade: Trade, full: Trade['full']): void {
    clearTimeout(trade.confirming);
    trade.stage = 'offering';
    trade.version++;
    trade.full = full;
    for (const party of trade.parties) party.accepted = false;
  }

  /** `leaver` knows already */
  private end(trade: Trade, reason: TradeEndReason, leaver?: RoomPlayer): void {
    this.remove(trade);
    for (const { player } of trade.parties) if (player !== leaver) player.socket.emit('tradeEnded', reason);
  }

  private remove(trade: Trade): void {
    clearTimeout(trade.waiting);
    clearTimeout(trade.confirming);
    for (const { player } of trade.parties) this.byPlayer.delete(player);
  }

  /** Not one that this player still has to answer */
  private findJoined(player: RoomPlayer): Trade | undefined {
    const trade = this.byPlayer.get(player);
    return trade?.waiting && trade.parties[1].player === player ? undefined : trade;
  }

  /** Sends the trade as it is now to those who are in it */
  private tell(trade: Trade): void {
    const { id, waiting, stage, version, full } = trade;
    for (const { player } of trade.parties) {
      if (!this.findJoined(player)) continue;
      const [mine, theirs] = getSides(trade, player);
      player.socket.emit('trade', {
        id,
        partnerId: theirs.player.id,
        partnerJoined: !waiting,
        stage,
        version,
        mine: { items: mine.items, accepted: mine.accepted },
        theirs: { items: theirs.items, accepted: theirs.accepted },
        full: full && { itemId: full.itemId, mine: full.player === player },
      });
    }
  }
}

/** First the player's own */
function getSides({ parties: [a, b] }: Trade, player: RoomPlayer): [TradeParty, TradeParty] {
  return a.player === player ? [a, b] : [b, a];
}

/** What `receiver` would get too many of, if anything */
function findFull(receiver: TradeParty, giver: TradeParty): Trade['full'] {
  const { player, items } = receiver;
  const tooMany = giver.items.find(({ itemId, count }) => {
    const given = items.find((item) => item.itemId === itemId)?.count ?? 0;
    return player.inventory.count(itemId) - given + count > MAX_ITEM_COUNT;
  });
  return tooMany ? { itemId: tooMany.itemId, player } : null;
}
