import type { Account, ApiClient } from '../../api/ApiClient';
import type { WorldSnapshot } from '../../net/protocol';
import { WorldConnection } from '../../net/WorldConnection';
import { orSignedOut } from './orSignedOut';
import { Screen } from './Screen';

const WORLD_NAME_MAX_LENGTH = 24;

export type HomeResult =
  | { type: 'enter'; worldName: string; connection: WorldConnection; snapshot: WorldSnapshot }
  | { type: 'loggedOut' }
  /** The session ended by itself. */
  | { type: 'signedOut' };

/** The home menu: enter a world by its name. `notice` is shown as an error. */
export function showHome(
  api: ApiClient,
  account: Account,
  worldName: string,
  notice: string,
): Promise<HomeResult> {
  return new Promise((resolve) => {
    const screen = new Screen(`Hi, ${account.username}!`);
    const closeModTools = addModTools(api);
    const finish = (result: HomeResult) => {
      closeModTools();
      screen.close();
      resolve(result);
    };
    const name = screen.addField({
      label: 'World name (letters and numbers)',
      autocomplete: 'off',
      maxLength: WORLD_NAME_MAX_LENGTH,
      value: worldName,
    });
    name.autocapitalize = 'characters';
    name.addEventListener('input', (e) => {
      // Changing the text while a phone keyboard is still composing it would double letters.
      if (!(e as InputEvent).isComposing) cleanUp(name);
    });
    name.addEventListener('compositionend', () => cleanUp(name));

    screen.addSubmit('Enter world', () =>
      orSignedOut(
        async () => {
          cleanUp(name);
          if (!name.value) {
            screen.showError('Type the name of a world. If it does not exist yet, it is made for you.');
            return;
          }
          const { connection, snapshot } = await WorldConnection.open(api, name.value);
          finish({ type: 'enter', worldName: name.value, connection, snapshot });
        },
        () => finish({ type: 'signedOut' }),
      ),
    );
    screen.addLink('Log out', async () => {
      await api.logout();
      finish({ type: 'loggedOut' });
    });
    screen.showError(notice);
  });
}

/** For players with a role, once it is known that they have one. Returns what takes them away again. */
function addModTools(api: ApiClient): () => void {
  let closed = false;
  let tools: { destroy(): void } | undefined;
  const add = async () => {
    const answer = await api.getModTools();
    if (closed || answer.powers.length === 0) return;
    // Only a few players need this
    const { HomeModTools } = await import('../../mod/HomeModTools');
    if (!closed) tools = new HomeModTools(api, answer);
  };
  add().catch((error: unknown) => console.warn('Could not get the mod tools', error));
  return () => {
    closed = true;
    tools?.destroy();
  };
}

/** Uppercase letters and numbers only, like the server saves them. Keeps the cursor in place. */
function cleanUp(input: HTMLInputElement): void {
  const clean = (text: string) => text.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const value = clean(input.value);
  if (value === input.value) return;
  const cursor = clean(input.value.slice(0, input.selectionStart ?? undefined)).length;
  input.value = value;
  input.setSelectionRange(cursor, cursor);
}
