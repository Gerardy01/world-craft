import type { AreaLockChange, AreaLockDetails } from '../net/protocol';
import { createActionButton } from './friendButtons';
import { createHeading, createList, createRow, createText, FriendDialog } from './FriendDialog';

/** What the owner can do with their lock. These throw an ApiError with a message for the player. */
export interface AreaLockActions {
  get(): Promise<AreaLockDetails>;
  /** Returns how the lock is afterwards. */
  change(change: AreaLockChange): Promise<AreaLockDetails>;
}

/** About a lock for a part of the world, opened with the wrench on it. Only for who placed it. */
export class AreaLockDialog {
  private readonly actions: AreaLockActions;
  private readonly dialog: FriendDialog;
  /** As it was last shown. */
  private shown = '';

  constructor(lockName: string, actions: AreaLockActions) {
    this.actions = actions;
    this.dialog = new FriendDialog(lockName[0].toUpperCase() + lockName.slice(1));
    const load = this.createButton('Show lock', 'friend-main', () => actions.get());
    // Only stays to be pressed again if this doesn't work.
    this.dialog.show(load);
    load.click();
  }

  close(): void {
    this.dialog.close();
  }

  /** Call when someone came or left, or may do something else now. */
  async updatePlayers(): Promise<void> {
    if (this.dialog.signal.aborted) return;
    try {
      this.showDetails(await this.actions.get());
    } catch {
      // What shows is from just before, and the server checks everything.
    }
  }

  private showDetails(details: AreaLockDetails): void {
    // Not for nothing: it would take away a button that is being pressed.
    const key = JSON.stringify(details);
    if (key === this.shown) return;
    this.shown = key;

    const { size, covered, members, others } = details;
    const shapes = document.createElement('div');
    shapes.className = 'friend-answer';
    shapes.append(
      this.createChangeButton('Fit to blocks', 'friend-main', { type: 'shape', shape: 'blocks' }),
      this.createChangeButton(`${size}x${size} square`, '', { type: 'shape', shape: 'square' }),
    );
    const memberRows = members.map((name) => {
      const remove = this.createChangeButton('Remove', '', { type: 'take', name });
      remove.ariaLabel = `Remove access of ${name}`;
      return createRow(createText(name, 'friend-name'), remove);
    });
    const otherRows = others.map(({ id, name }) => {
      const give = this.createChangeButton('Give access', '', { type: 'give', playerId: id });
      give.ariaLabel = `Give access to ${name}`;
      return createRow(createText(name, 'friend-name'), give);
    });
    this.dialog.show(
      createHeading(`Area (${covered} of ${size * size} tiles)`),
      shapes,
      createText('Fit to blocks covers the blocks and walls connected to the lock, and no empty space.', 'friend-note'),
      createHeading(`Players with access (${members.length})`),
      members.length > 0 ? createList(memberRows) : createText('Only you can build here.', 'friend-note'),
      createHeading(`Players in this world (${others.length})`),
      others.length > 0 ? createList(otherRows) : createText('Nobody else to give access to.', 'friend-note'),
    );
  }

  private createChangeButton(text: string, className: string, change: AreaLockChange): HTMLButtonElement {
    return this.createButton(text, className, () => this.actions.change(change));
  }

  /** Shows what `action` returns. */
  private createButton(text: string, className: string, action: () => Promise<AreaLockDetails>): HTMLButtonElement {
    return createActionButton(
      text,
      className,
      async () => this.showDetails(await action()),
      this.dialog.showProblem,
    );
  }
}
