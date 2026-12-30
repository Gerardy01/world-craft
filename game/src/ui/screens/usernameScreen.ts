import type { Account, ApiClient } from '../../api/ApiClient';
import { orSignedOut } from './orSignedOut';
import { Screen } from './Screen';

/** Picking a player name, once. Resolves to undefined if the player got signed out. */
export function showUsername(api: ApiClient): Promise<Account | undefined> {
  return new Promise((resolve) => {
    const screen = new Screen('Pick your player name');
    const finish = (account?: Account) => {
      screen.close();
      resolve(account);
    };
    screen.addText('3 to 20 letters, numbers or underscores. You can also log in with it.');
    const name = screen.addField({ label: 'Player name', autocomplete: 'off', maxLength: 20 });
    screen.addSubmit('Continue', () =>
      orSignedOut(
        async () => finish(await api.setUsername(name.value.trim())),
        () => finish(),
      ),
    );
  });
}
