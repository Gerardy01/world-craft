import { ApiError } from '../api/ApiClient';
import type { WorldConnection } from '../net/WorldConnection';
import type { TradeEndReason, TradeState } from '../net/protocol';
import { TradeDialog } from './TradeDialog';
import { TradeRequest } from './TradeRequest';

/** Where the player picks items from. */
interface ItemPicker {
  startPicking(onPick: (itemId: number) => void): void;
  showPicked(itemIds: readonly number[]): void;
  stopPicking(): void;
}

interface TradingOptions {
  picker: ItemPicker;
  /** Of another player, as shown above them. */
  getName: (playerId: number) => string;
  createIcon: (itemId: number) => HTMLElement;
  /** How many the player has of an item. */
  getCount: (itemId: number) => number;
  /** Shows a short message. */
  tell: (message: string) => void;
  /** Called before the window opens. */
  onOpen: () => void;
}

/** Trading with other players: being asked to, and the window. The server keeps track of what is offered. */
export class Trading {
  private readonly connection: WorldConnection;
  private readonly options: TradingOptions;
  private request?: TradeRequest;
  private dialog?: TradeDialog;
  /** Whether that is asking for the last time. */
  private confirming = false;
  /** Who it is with. Their name isn't known any more once they left. */
  private partner = '';
  /** The last one this player stopped: news about it may still be on its way. */
  private leftId?: number;

  constructor(connection: WorldConnection, options: TradingOptions) {
    this.connection = connection;
    this.options = options;
  }

  /** Another player wants to trade. */
  ask(tradeId: number, playerId: number): void {
    const { connection, options } = this;
    this.close();
    this.partner = options.getName(playerId);
    const request = new TradeRequest(this.partner, {
      onAgree: async () => {
        try {
          // Opens the window too
          await connection.trade(playerId);
        } catch (error) {
          options.tell(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
        }
        request.close();
      },
      onDecline: () => {
        request.close();
        connection.leaveTrade(tradeId);
      },
    });
    this.request = request;
  }

  show(state: TradeState): void {
    const { connection, options } = this;
    if (state.id === this.leftId) return;
    if (state.stage === 'confirming' && state.mine.accepted) {
      // Done here. Should it still fail, the window comes back.
      this.close();
      options.tell(`Waiting for ${this.partner} to confirm…`);
      return;
    }
    if (!this.dialog) {
      this.request?.close();
      options.onOpen();
      this.partner = options.getName(state.partnerId);
      this.dialog = new TradeDialog(this.partner, {
        createIcon: options.createIcon,
        getCount: options.getCount,
        onOffer: (itemId, count) => connection.offer(itemId, count),
        onAccept: (version) => {
          connection.acceptTrade(version);
          if (this.confirming) this.close();
        },
        onCancel: () => {
          this.leftId = state.id;
          this.close();
          connection.leaveTrade(state.id);
        },
      });
    }
    this.confirming = state.stage === 'confirming';
    this.dialog.show(state);
    const { dialog } = this;
    if (this.confirming) options.picker.stopPicking();
    else {
      options.picker.startPicking((itemId) => dialog.pick(itemId));
      options.picker.showPicked(state.mine.items.map(({ itemId }) => itemId));
    }
  }

  /** The player's items changed. */
  updateItems(): void {
    this.dialog?.updateItems();
  }

  /** It was stopped, though not by this player. */
  end(reason: TradeEndReason): void {
    const { partner } = this;
    const unanswered = this.request !== undefined;
    this.close();
    const messages: Record<TradeEndReason, string> = {
      cancelled: `${partner} cancelled the trade.`,
      declined: `${partner} doesn't want to trade now.`,
      noAnswer: unanswered ? '' : `${partner} didn't answer.`,
      left: `${partner} left, so the trade is off.`,
      changed: 'Someone no longer had what they offered, so the trade is off.',
      tooLate: 'That took too long, so the trade is off.',
    };
    if (messages[reason]) this.options.tell(messages[reason]);
  }

  /** It worked out. */
  finish(partnerId: number): void {
    this.close();
    this.options.tell(`You traded with ${this.options.getName(partnerId)}!`);
  }

  /** Takes away all there is to see of it. */
  close(): void {
    this.request?.close();
    this.request = undefined;
    if (!this.dialog) return;
    this.dialog.close();
    this.dialog = undefined;
    this.options.picker.stopPicking();
  }
}
