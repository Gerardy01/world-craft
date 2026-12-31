import type { ApiClient } from '../api/ApiClient';
import { loadItemIcon } from '../itemIcon';
import type { ItemStack, ModTools } from '../net/protocol';
import { AddItemDialog } from './AddItemDialog';
import { ChangeNameDialog } from './ChangeNameDialog';
import { ModMenu } from './ModMenu';
import { ModPowers } from './ModPowers';

/** The mod tools on the home screen, where there is no live connection. What is switched on there counts in every world. */
export class HomeModTools {
  private readonly api: ApiClient;
  private readonly menu: ModMenu;
  private readonly powers: ModPowers;
  private inventory: ItemStack[];
  private addItemDialog?: AddItemDialog;
  private changeNameDialog?: ChangeNameDialog;
  /** Goes up with every item asked for: an answer to an earlier one may be older. */
  private asked = 0;

  constructor(api: ApiClient, { powers, inventory }: ModTools) {
    this.api = api;
    this.inventory = inventory;
    this.powers = new ModPowers(() => this.menu.update());
    this.menu = new ModMenu(this.powers, {
      setPower: async (key, active) => this.powers.reset(await api.setPower(key, active)),
      open: { addItem: () => this.openAddItem(), changeName: () => this.openChangeName() },
    });
    this.menu.showAtHome();
    this.powers.reset(powers);
  }

  destroy(): void {
    this.addItemDialog?.close();
    this.changeNameDialog?.close();
    this.menu.destroy();
  }

  private openChangeName(): void {
    this.changeNameDialog = new ChangeNameDialog(this.powers.alias, async (alias) =>
      this.powers.reset(await this.api.setAlias(alias)),
    );
  }

  private openAddItem(): void {
    this.addItemDialog = new AddItemDialog({
      createIcon: loadItemIcon,
      getCount: (itemId) => this.inventory.find((stack) => stack.itemId === itemId)?.count ?? 0,
      onAdd: async (itemId) => {
        const number = ++this.asked;
        const inventory = await this.api.addItem(itemId);
        if (number !== this.asked) return;
        this.inventory = inventory;
        this.addItemDialog?.update();
      },
    });
  }
}
