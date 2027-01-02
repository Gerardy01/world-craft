import type { ApiClient } from '../api/ApiClient';
import { loadItemIcon } from '../itemIcon';
import type { ModTools } from '../net/protocol';
import { AddGemsDialog } from './AddGemsDialog';
import { AddItemDialog } from './AddItemDialog';
import { ChangeNameDialog } from './ChangeNameDialog';
import { ModMenu } from './ModMenu';
import { ModPowers } from './ModPowers';

/** The mod tools on the home screen, where there is no live connection. What is switched on there counts in every world. */
export class HomeModTools {
  private readonly api: ApiClient;
  private readonly menu: ModMenu;
  private readonly powers: ModPowers;
  private gems: number;
  private addItemDialog?: AddItemDialog;
  private addGemsDialog?: AddGemsDialog;
  private changeNameDialog?: ChangeNameDialog;

  constructor(api: ApiClient, { powers, gems }: ModTools) {
    this.api = api;
    this.gems = gems;
    this.powers = new ModPowers(() => this.menu.update());
    this.menu = new ModMenu(this.powers, {
      setPower: async (key, active) => this.powers.reset(await api.setPower(key, active)),
      open: {
        addItem: () => this.openAddItem(),
        addGems: () => this.openAddGems(),
        changeName: () => this.openChangeName(),
      },
    });
    this.menu.showAtHome();
    this.powers.reset(powers);
  }

  destroy(): void {
    this.addItemDialog?.close();
    this.addGemsDialog?.close();
    this.changeNameDialog?.close();
    this.menu.destroy();
  }

  private openChangeName(): void {
    this.changeNameDialog = new ChangeNameDialog(this.powers.alias, async (alias) =>
      this.powers.reset(await this.api.setAlias(alias)),
    );
  }

  private openAddGems(): void {
    const dialog = new AddGemsDialog(this.gems, async (amount) => {
      this.gems = await this.api.addGems(amount);
      dialog.update(this.gems);
    });
    this.addGemsDialog = dialog;
  }

  private openAddItem(): void {
    this.addItemDialog = new AddItemDialog({
      createIcon: loadItemIcon,
      find: (query) => this.api.findModItems(query),
      onAdd: async (itemId) => {
        await this.api.addItem(itemId);
      },
    });
  }
}
