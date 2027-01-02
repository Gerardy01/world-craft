import { SIGN_MAX_LENGTH } from '../config';
import { createActionButton } from './friendButtons';
import { createText, FriendDialog } from './FriendDialog';

/** To change what is written on a block, opened with the wrench on it. Only for those who may build there. */
export class SignDialog {
  private readonly dialog: FriendDialog;

  /** `onSave` throws an ApiError with a message for the player if it can't be done. */
  constructor(blockName: string, text: string, onSave: (text: string) => Promise<void>) {
    const dialog = new FriendDialog(`Edit ${blockName}`);
    this.dialog = dialog;
    const field = document.createElement('textarea');
    field.className = 'friend-field';
    field.ariaLabel = 'Text';
    field.placeholder = 'Write something';
    field.maxLength = SIGN_MAX_LENGTH;
    field.rows = 3;
    field.enterKeyHint = 'done';
    field.value = text;
    const count = createText('', 'friend-note');
    const showCount = () => (count.textContent = `${field.value.length} / ${SIGN_MAX_LENGTH}`);
    const save = createActionButton(
      'Save',
      'friend-main',
      async () => {
        await onSave(field.value);
        this.close();
      },
      dialog.showProblem,
    );
    field.addEventListener('input', showCount);
    // The text is one line, however it wraps, so Enter saves. A window doesn't get to see any keys (see `openModal`).
    field.addEventListener('beforeinput', (e) => {
      if (e.inputType !== 'insertLineBreak') return;
      e.preventDefault();
      save.click();
    });
    showCount();
    dialog.show(field, count, save);
  }

  close(): void {
    this.dialog.close();
  }
}
