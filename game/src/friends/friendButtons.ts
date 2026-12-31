import { ApiError, type Friend, type FriendRequest } from '../api/ApiClient';
import type { Friends } from './Friends';

const HOUR = 60 * 60 * 1000;
/** A second tap this soon after the first, in ms, was not meant to agree. */
const DOUBLE_TAP_TIME = 500;

/** How long a request is still open, like '3 days'. */
export function getTimeLeft({ expiresAt }: FriendRequest): string {
  const hours = Math.max(Math.ceil((Date.parse(expiresAt) - Date.now()) / HOUR), 1);
  if (hours >= 24) return count(Math.round(hours / 24), 'day');
  return count(hours, 'hour');
}

function count(amount: number, unit: string): string {
  return `${amount} ${unit}${amount === 1 ? '' : 's'}`;
}

/** Can't be pressed again until `action` is done. What goes wrong is passed to `onProblem`. */
export function createActionButton(
  text: string,
  className: string,
  action: () => Promise<void>,
  onProblem: (message: string) => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', async () => {
    onProblem('');
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      onProblem(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
    }
    button.disabled = false;
  });
  return button;
}

/** Accept and decline, for a request the player got. */
export function createAnswerButtons(
  friends: Friends,
  { id, username }: FriendRequest,
  onProblem: (message: string) => void,
): HTMLElement {
  const buttons = document.createElement('div');
  buttons.className = 'friend-answer';
  const accept = createActionButton('Accept', 'friend-main', () => friends.accept(id), onProblem);
  accept.ariaLabel = `Accept ${username}`;
  const decline = createActionButton('Decline', '', () => friends.decline(id), onProblem);
  decline.ariaLabel = `Decline ${username}`;
  buttons.append(decline, accept);
  return buttons;
}

/** Removes a friend, after asking whether that is really meant. */
export function createRemoveButtons(
  friends: Friends,
  { id, username }: Friend,
  onProblem: (message: string) => void,
): HTMLElement {
  const buttons = document.createElement('div');
  buttons.className = 'friend-answer';
  const ask = document.createElement('button');
  ask.type = 'button';
  ask.textContent = 'Remove';
  ask.ariaLabel = `Remove ${username}`;
  const keep = document.createElement('button');
  keep.type = 'button';
  keep.textContent = 'Keep';
  keep.ariaLabel = `Keep ${username}`;
  const remove = createActionButton('Remove?', 'friend-danger', () => friends.remove(id), onProblem);
  remove.ariaLabel = `Really remove ${username}`;

  ask.addEventListener('click', () => {
    remove.disabled = true;
    setTimeout(() => (remove.disabled = false), DOUBLE_TAP_TIME);
    buttons.replaceChildren(remove, keep);
  });
  keep.addEventListener('click', () => buttons.replaceChildren(ask));
  buttons.append(ask);
  return buttons;
}
