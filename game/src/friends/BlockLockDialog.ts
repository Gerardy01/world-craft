import { ApiError } from '../api/ApiClient';
import { createText, FriendDialog } from './FriendDialog';

/** To lock or unlock a block, opened with the wrench on it. Only for the owner of the world and co-admins. */
export class BlockLockDialog {
  private readonly dialog: FriendDialog;
  private readonly checkbox = document.createElement('input');

  /** `onChange` throws an ApiError with a message for the player if it can't be done. */
  constructor(blockName: string, locked: boolean, onChange: (locked: boolean) => Promise<void>) {
    const { checkbox } = this;
    const dialog = new FriendDialog(blockName[0].toUpperCase() + blockName.slice(1));
    this.dialog = dialog;
    checkbox.type = 'checkbox';
    checkbox.checked = locked;
    checkbox.addEventListener('change', async () => {
      dialog.showProblem('');
      const { checked } = checkbox;
      checkbox.disabled = true;
      try {
        await onChange(checked);
      } catch (error) {
        checkbox.checked = !checked;
        dialog.showProblem(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
      }
      checkbox.disabled = false;
    });
    const label = document.createElement('label');
    label.className = 'friend-checkbox';
    label.append(checkbox, 'Locked');
    dialog.show(label, createText('While locked, only the owner and co-admins can pass through.', 'friend-note'));
  }

  close(): void {
    this.dialog.close();
  }
}
