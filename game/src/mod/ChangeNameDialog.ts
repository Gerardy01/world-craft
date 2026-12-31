import { ApiError } from '../api/ApiClient';
import { createActionButton } from '../friends/friendButtons';
import { createText, FriendDialog } from '../friends/FriendDialog';
import { createForm } from './createForm';
import './mod.css';

/** As for usernames, or it would show that it isn't one. */
const NAME = /^[A-Za-z0-9_]{3,20}$/;

/** To go by another name in worlds. */
export class ChangeNameDialog {
  private readonly dialog = new FriendDialog('Change name');

  /** `alias` is the name they go by now, or null for their own. `onChange` throws an ApiError with a message for the player. */
  constructor(alias: string | null, onChange: (alias: string | null) => Promise<void>) {
    const { dialog } = this;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'mod-search';
    input.placeholder = 'Any name';
    input.ariaLabel = 'Name to show';
    input.autocomplete = 'off';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.maxLength = 20;
    input.value = alias ?? '';
    const change = async (name: string | null) => {
      await onChange(name);
      this.close();
    };
    const save = createActionButton(
      'Use this name',
      'friend-main',
      async () => {
        if (!NAME.test(input.value)) throw new ApiError('', 'A name has 3 to 20 letters, numbers or underscores.');
        await change(input.value);
      },
      dialog.showProblem,
    );
    const own = createActionButton('Back to my own name', '', () => change(null), dialog.showProblem);
    dialog.show(
      createForm(input, () => save.click()),
      createText("Others see this name in worlds, without your role. Your account doesn't change.", 'friend-note'),
      save,
      ...(alias === null ? [] : [own]),
    );
  }

  close(): void {
    this.dialog.close();
  }
}
