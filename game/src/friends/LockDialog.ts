import type { WorldMembers } from '../net/protocol';
import { createActionButton } from './friendButtons';
import { createHeading, createList, createRow, createText, FriendDialog } from './FriendDialog';

const MINUTE = 60 * 1000;

/** What the owner can do with their lock. These throw an ApiError with a message for the player. */
export interface LockActions {
  getMembers(): Promise<WorldMembers>;
  setCoAdmin(name: string, coAdmin: boolean): Promise<void>;
  /** Returns how that is afterwards. */
  unban(name: string): Promise<WorldMembers>;
}

/** About the world lock, opened with the wrench on it. Only for the owner. */
export class LockDialog {
  private readonly actions: LockActions;
  private readonly dialog = new FriendDialog('World lock');

  constructor(actions: LockActions) {
    this.actions = actions;
    const load = this.createButton('Show co-admins and bans', 'friend-main', () => actions.getMembers());
    // Only stays to be pressed again if this doesn't work.
    this.dialog.show(load);
    load.click();
  }

  close(): void {
    this.dialog.close();
  }

  private showMembers({ coAdmins, banned }: WorldMembers): void {
    const coAdminRows = coAdmins.map((name) => {
      const remove = this.createButton('Remove', '', async () => {
        await this.actions.setCoAdmin(name, false);
        return this.actions.getMembers();
      });
      remove.ariaLabel = `Remove co-admin ${name}`;
      return createRow(createText(name, 'friend-name'), remove);
    });
    const bannedRows = banned.map(({ name, timeLeft }) => {
      const label = createText(name, 'friend-name');
      const left = document.createElement('small');
      left.textContent = `${Math.ceil(timeLeft / MINUTE)} min left`;
      label.append(left);
      const unban = this.createButton('Unban', '', () => this.actions.unban(name));
      unban.ariaLabel = `Unban ${name}`;
      return createRow(label, unban);
    });
    this.dialog.show(
      createHeading(`Co-admins (${coAdmins.length})`),
      coAdmins.length > 0
        ? createList(coAdminRows)
        : createText('Nobody yet. Use the wrench beside a player to add one.', 'friend-note'),
      createHeading(`Banned players (${banned.length})`),
      banned.length > 0 ? createList(bannedRows) : createText('Nobody is banned from this world.', 'friend-note'),
    );
  }

  /** Shows what `action` returns. */
  private createButton(text: string, className: string, action: () => Promise<WorldMembers>): HTMLButtonElement {
    return createActionButton(
      text,
      className,
      async () => this.showMembers(await action()),
      this.dialog.showProblem,
    );
  }
}
