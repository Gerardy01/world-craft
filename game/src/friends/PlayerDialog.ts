import { createActionButton, createAnswerButtons, createConfirmButtons, getTimeLeft } from './friendButtons';
import { createText, FriendDialog } from './FriendDialog';
import type { Friends } from './Friends';

/** What the owner of the world and co-admins can do about a player. Those that return a promise throw an ApiError with a message. */
export interface PlayerActions {
  /** Whether the player is one now. Undefined if nothing here can be done about them, like after they left. */
  isCoAdmin(name: string): boolean | undefined;
  pull(name: string): Promise<void>;
  kill(name: string): Promise<void>;
  /** Whether this player decides who is a co-admin. */
  maySetCoAdmin(): boolean;
  setCoAdmin(name: string, coAdmin: boolean): Promise<void>;
  ban(name: string): Promise<void>;
}

/** About another player, opened with the wrench beside their name. */
export class PlayerDialog {
  private readonly friends: Friends;
  private readonly username: string;
  private readonly actions: PlayerActions;
  private readonly dialog: FriendDialog;
  private readonly friendPart = document.createElement('div');
  private readonly powersPart = document.createElement('div');
  /** What `powersPart` was made for. */
  private shownCoAdmin?: boolean;

  constructor(friends: Friends, username: string, actions: PlayerActions) {
    this.friends = friends;
    this.username = username;
    this.actions = actions;
    this.dialog = new FriendDialog(username);
    this.friendPart.className = 'friend-content';
    this.powersPart.className = 'friend-content';
    this.dialog.show(this.friendPart, this.powersPart);
    friends.onChange(() => this.updateFriend(), this.dialog.signal);
    this.updateFriend();
    this.updatePowers();
    void friends.refresh();
  }

  close(): void {
    this.dialog.close();
  }

  /** Call when what `PlayerActions.isCoAdmin` returns may have changed. */
  updatePowers(): void {
    const { actions, username, dialog } = this;
    const coAdmin = actions.isCoAdmin(username);
    this.powersPart.hidden = coAdmin === undefined;
    // Not for nothing: it would take away a button that is being pressed.
    if (this.shownCoAdmin === coAdmin) return;
    this.shownCoAdmin = coAdmin;
    if (coAdmin === undefined) {
      this.powersPart.replaceChildren();
      return;
    }

    // Done with this window after most of these, and what they do is behind it.
    const createButton = (text: string, className: string, action: (name: string) => Promise<void>) =>
      createActionButton(
        text,
        className,
        async () => {
          await action(username);
          this.close();
        },
        dialog.showProblem,
      );
    const setCoAdmin = createActionButton(
      coAdmin ? 'Remove co-admin' : 'Make co-admin',
      '',
      () => actions.setCoAdmin(username, !coAdmin),
      dialog.showProblem,
    );
    this.powersPart.replaceChildren(
      createButtonRow(
        createButton('Pull', '', (name) => actions.pull(name)),
        createButton('Kill', '', (name) => actions.kill(name)),
      ),
      ...(actions.maySetCoAdmin() ? [setCoAdmin] : []),
      createButton('Ban', 'friend-danger', (name) => actions.ban(name)),
    );
  }

  private updateFriend(): void {
    const { friends, username, dialog, friendPart } = this;
    const relation = friends.getRelation(username);
    switch (relation.type) {
      case 'none':
        friendPart.replaceChildren(
          createActionButton('Add friend', 'friend-main', () => friends.request(username), dialog.showProblem),
        );
        break;
      case 'sent':
        friendPart.replaceChildren(
          createText('Friend request sent.'),
          createText(`Without an answer it expires in ${getTimeLeft(relation.request)}.`, 'friend-note'),
        );
        break;
      case 'received':
        friendPart.replaceChildren(
          createText(`${username} wants to be your friend.`),
          createAnswerButtons(friends, relation.request, dialog.showProblem),
        );
        break;
      case 'friend':
        friendPart.replaceChildren(
          createText('You are friends.'),
          createConfirmButtons(
            'Remove',
            username,
            () => friends.remove(relation.friend.id),
            dialog.showProblem,
            'Remove friend',
          ),
        );
    }
  }
}

function createButtonRow(...buttons: HTMLElement[]): HTMLElement {
  const row = document.createElement('div');
  row.className = 'friend-answer';
  row.append(...buttons);
  return row;
}
