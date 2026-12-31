import type { BannedPlayer } from '../net/protocol';
import { createActionButton } from './friendButtons';
import { createHeading, createList, createRow, createText, FriendDialog } from './FriendDialog';

const MINUTE = 60 * 1000;

/** What the owner can ask about their world. These throw an ApiError with a message for the player. */
export interface BanActions {
  getBans(): Promise<BannedPlayer[]>;
  /** Returns who is still banned. */
  unban(name: string): Promise<BannedPlayer[]>;
}

/** About the world lock, opened with the wrench on it. Only for the owner. */
export class LockDialog {
  private readonly actions: BanActions;
  private readonly dialog = new FriendDialog('World lock');

  constructor(actions: BanActions) {
    this.actions = actions;
    const { dialog } = this;
    const load = createActionButton(
      'Show banned players',
      'friend-main',
      async () => this.showBans(await actions.getBans()),
      dialog.showProblem,
    );
    // Only stays to be pressed again if this doesn't work.
    dialog.show(load);
    load.click();
  }

  close(): void {
    this.dialog.close();
  }

  private showBans(bans: BannedPlayer[]): void {
    const heading = createHeading(`Banned players (${bans.length})`);
    if (bans.length === 0) {
      this.dialog.show(heading, createText('Nobody is banned from this world.', 'friend-note'));
      return;
    }
    const rows = bans.map(({ name, timeLeft }) => {
      const label = createText(name, 'friend-name');
      const left = document.createElement('small');
      left.textContent = `${Math.ceil(timeLeft / MINUTE)} min left`;
      label.append(left);
      const unban = createActionButton(
        'Unban',
        '',
        async () => this.showBans(await this.actions.unban(name)),
        this.dialog.showProblem,
      );
      unban.ariaLabel = `Unban ${name}`;
      return createRow(label, unban);
    });
    this.dialog.show(heading, createList(rows));
  }
}
