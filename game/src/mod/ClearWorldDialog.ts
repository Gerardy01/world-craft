import { ALL_BLOCKS } from '../blocks/blocks';
import { createActionButton, ignoreDoubleTap } from '../friends/friendButtons';
import { createText, FriendDialog } from '../friends/FriendDialog';

/** The names of what clearing leaves there. */
const STAYING = [...new Set(ALL_BLOCKS.filter(({ clearable }) => !clearable).map(({ name }) => name))];

/** Asks whether a world really has to be cleared. */
export class ClearWorldDialog {
  private readonly dialog: FriendDialog;

  /** `onClear` throws an ApiError with a message for the player if it can't be done. */
  constructor(worldName: string, onClear: () => Promise<void>) {
    const dialog = new FriendDialog(`Clear ${worldName}?`);
    this.dialog = dialog;
    const clear = async () => {
      await onClear();
      this.close();
    };
    const button = createActionButton('Clear world', 'friend-danger', clear, dialog.showProblem);
    ignoreDoubleTap(button);
    dialog.show(
      createText('All blocks, walls and dropped items in this world will be gone for good. This can\'t be undone.'),
      createText(`What stays: ${STAYING.join(', ')}.`, 'friend-note'),
      button,
    );
  }

  close(): void {
    this.dialog.close();
  }
}
