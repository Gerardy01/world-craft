import '../ui/hudButton.css';
import { createAnswerButtons, createRemoveButtons, getTimeLeft } from './friendButtons';
import { createText, FriendDialog } from './FriendDialog';
import type { Friends } from './Friends';

const ICON =
  '<path d="M9 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM1 20.5c0-4.5 3-7.5 8-7.5s8 3 8 7.5zM16.5 11.5a3.5 3.5 0 1 0-1.3-6.75 6 6 0 0 1-.7 6.2c.6.35 1.3.55 2 .55zM19 20.5h4c0-4-2.3-6.6-6.2-6.9A9 9 0 0 1 19 20.5z"/>';
/** The highest number shown on the button. */
const MAX_SHOWN = 99;

/** Button beside the menu button, with the number of friend requests, that opens a list of those and of all friends. */
export class FriendsMenu {
  private readonly friends: Friends;
  private readonly root = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly badge = document.createElement('span');
  private readonly destroying = new AbortController();
  private dialog?: FriendDialog;

  constructor(friends: Friends, parent: HTMLElement = document.body) {
    this.friends = friends;
    this.root.className = 'friends-control';
    this.button.type = 'button';
    this.button.className = 'hud-button friends-button';
    this.button.innerHTML = `<svg viewBox="0 0 24 24">${ICON}</svg>`;
    this.button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      this.button.blur();
      this.open();
    });
    this.badge.className = 'friends-badge';
    this.root.append(this.button, this.badge);
    parent.append(this.root);
    friends.onChange(() => this.updateBadge(), this.destroying.signal);
    this.updateBadge();
  }

  destroy(): void {
    this.destroying.abort();
    this.dialog?.close();
    this.root.remove();
  }

  private updateBadge(): void {
    const { length } = this.friends.received;
    this.badge.hidden = length === 0;
    this.badge.textContent = length > MAX_SHOWN ? `${MAX_SHOWN}+` : String(length);
    this.button.ariaLabel = length === 0 ? 'Friends' : `Friends, ${length} new`;
  }

  private open(): void {
    this.dialog?.close();
    const dialog = new FriendDialog('Friends');
    this.dialog = dialog;
    const update = () => this.showLists(dialog);
    this.friends.onChange(update, dialog.signal);
    update();
    void this.friends.refresh();
  }

  private showLists(dialog: FriendDialog): void {
    const { friends, received } = this.friends;
    const content: HTMLElement[] = [];
    if (received.length > 0) {
      const rows = received.map((request) => {
        const name = createText(request.username, 'friend-name');
        const left = document.createElement('small');
        left.textContent = `${getTimeLeft(request)} left`;
        name.append(left);
        return createRow(name, createAnswerButtons(this.friends, request, dialog.showProblem));
      });
      content.push(createHeading(`Requests (${received.length})`), createList(rows));
    }
    content.push(createHeading(`Friends (${friends.length})`));
    if (friends.length > 0) {
      const rows = friends.map((friend) =>
        createRow(
          createText(friend.username, 'friend-name'),
          createRemoveButtons(this.friends, friend, dialog.showProblem),
        ),
      );
      content.push(createList(rows));
    } else {
      content.push(
        createText('No friends yet. Tap Hit twice for the wrench, then the wrench beside a player.', 'friend-note'),
      );
    }
    dialog.show(...content);
  }
}

function createHeading(text: string): HTMLElement {
  const heading = document.createElement('h3');
  heading.textContent = text;
  return heading;
}

function createList(rows: HTMLElement[]): HTMLElement {
  const list = document.createElement('ul');
  list.append(...rows);
  return list;
}

function createRow(...content: HTMLElement[]): HTMLElement {
  const row = document.createElement('li');
  row.append(...content);
  return row;
}
