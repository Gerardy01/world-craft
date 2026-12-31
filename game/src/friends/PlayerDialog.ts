import { createActionButton, createAnswerButtons, createRemoveButtons, getTimeLeft } from './friendButtons';
import { createText, FriendDialog } from './FriendDialog';
import type { Friends } from './Friends';

/** About another player, opened with the wrench beside their name. */
export class PlayerDialog {
  private readonly friends: Friends;
  private readonly username: string;
  private readonly dialog: FriendDialog;

  constructor(friends: Friends, username: string) {
    this.friends = friends;
    this.username = username;
    this.dialog = new FriendDialog(username);
    friends.onChange(() => this.update(), this.dialog.signal);
    this.update();
    void friends.refresh();
  }

  close(): void {
    this.dialog.close();
  }

  private update(): void {
    const { friends, username, dialog } = this;
    const relation = friends.getRelation(username);
    switch (relation.type) {
      case 'none':
        dialog.show(
          createActionButton('Add friend', 'friend-main', () => friends.request(username), dialog.showProblem),
        );
        break;
      case 'sent':
        dialog.show(
          createText('Friend request sent.'),
          createText(`Without an answer it expires in ${getTimeLeft(relation.request)}.`, 'friend-note'),
        );
        break;
      case 'received':
        dialog.show(
          createText(`${username} wants to be your friend.`),
          createAnswerButtons(friends, relation.request, dialog.showProblem),
        );
        break;
      case 'friend':
        dialog.show(
          createText('You are friends.'),
          createRemoveButtons(friends, relation.friend, dialog.showProblem),
        );
    }
  }
}
