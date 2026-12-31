import { createActionButton, createAnswerButtons, createConfirmButtons, getTimeLeft } from './friendButtons';
import { createText, FriendDialog } from './FriendDialog';
import type { Friends } from './Friends';

/** What the owner of the world can do about a player. The last two throw an ApiError with a message for the owner. */
export interface OwnerActions {
  /** Undefined if there is nothing to do: the world isn't theirs, or the player has left. */
  isCoAdmin(name: string): boolean | undefined;
  setCoAdmin(name: string, coAdmin: boolean): Promise<void>;
  ban(name: string): Promise<void>;
}

/** About another player, opened with the wrench beside their name. */
export class PlayerDialog {
  private readonly friends: Friends;
  private readonly username: string;
  private readonly owner: OwnerActions;
  private readonly dialog: FriendDialog;
  private readonly friendPart = document.createElement('div');
  private readonly ownerPart = document.createElement('div');

  constructor(friends: Friends, username: string, owner: OwnerActions) {
    this.friends = friends;
    this.username = username;
    this.owner = owner;
    this.dialog = new FriendDialog(username);
    this.friendPart.className = 'friend-content';
    this.ownerPart.className = 'friend-content';
    this.dialog.show(this.friendPart, this.ownerPart);
    friends.onChange(() => this.updateFriend(), this.dialog.signal);
    this.updateFriend();
    this.updateOwner();
    void friends.refresh();
  }

  close(): void {
    this.dialog.close();
  }

  /** Call when what `OwnerActions.isCoAdmin` returns may have changed. */
  updateOwner(): void {
    const { owner, username, dialog } = this;
    const coAdmin = owner.isCoAdmin(username);
    this.ownerPart.hidden = coAdmin === undefined;
    // Not for nothing: it would take away a button that is being pressed.
    const state = String(coAdmin);
    if (this.ownerPart.dataset.coAdmin === state) return;
    this.ownerPart.dataset.coAdmin = state;
    if (coAdmin === undefined) {
      this.ownerPart.replaceChildren();
      return;
    }
    const ban = async () => {
      await owner.ban(username);
      this.close();
    };
    this.ownerPart.replaceChildren(
      createActionButton(
        coAdmin ? 'Remove co-admin' : 'Make co-admin',
        '',
        () => owner.setCoAdmin(username, !coAdmin),
        dialog.showProblem,
      ),
      createActionButton('Ban', 'friend-danger', ban, dialog.showProblem),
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
