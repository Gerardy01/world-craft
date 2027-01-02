import { createActionButton } from '../friends/friendButtons';
import { createText, FriendDialog } from '../friends/FriendDialog';
import { createGemAmount } from '../gems/gemAmount';
import { MOD_GEMS } from '../items/modItems';
import './mod.css';

/** To add gems to the player's own, as often as they like. */
export class AddGemsDialog {
  private readonly dialog = new FriendDialog('Add gems');
  private readonly balance = createText('');

  /** `gems` is how many the player has. `onAdd` throws an ApiError with a message for the player if it can't be done. */
  constructor(gems: number, onAdd: (amount: number) => Promise<void>) {
    const buttons = MOD_GEMS.map((amount) => {
      const button = createActionButton('', 'friend-main', () => onAdd(amount), this.dialog.showProblem);
      button.ariaLabel = `Add ${amount} gems`;
      button.append(createGemAmount(amount));
      return button;
    });
    this.update(gems);
    this.dialog.show(this.balance, ...buttons);
  }

  /** Call when the player has another number of gems. */
  update(gems: number): void {
    this.balance.replaceChildren('You have ', createGemAmount(gems));
  }

  close(): void {
    this.dialog.close();
  }
}
