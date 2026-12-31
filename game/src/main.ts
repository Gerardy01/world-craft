import { ApiClient, ApiError, SignedOutError, type Account } from './api/ApiClient';
import './audioContext';
import { Chat } from './chat/Chat';
import { type EndReason, WorldConnection } from './net/WorldConnection';
import { hideLoading, LOADING_STEPS, setLoadingProgress, showLoading, showLoadingProblem } from './ui/loadingScreen';
import { showHome } from './ui/screens/homeScreen';
import { showLogin } from './ui/screens/loginScreen';
import { Screen } from './ui/screens/Screen';
import { showUsername } from './ui/screens/usernameScreen';
import { readWorldFromUrl, setWorldInUrl } from './worldUrl';

const SIGNED_OUT = 'You have been signed out. Please log in again.';

/** What to tell a player who is back at the home screen without having left. */
const END_NOTICES: Record<Exclude<EndReason, 'signedOut' | 'passwordChanged'>, string> = {
  otherDevice: 'You entered a world on another device or tab.',
  banned: 'You were banned from this world.',
  failed: 'The connection was lost. Please enter again.',
};

const api = new ApiClient();
const chat = new Chat();

/**
 * The way through the menus: log in, pick a name if there is none, then home and worlds.
 * With a world in the address, that one is entered without stopping at home.
 */
async function run(): Promise<never> {
  let account = await restoreSession();
  let notice = '';
  let homeNotice = '';
  let worldName = '';
  /** Whose chat it is, by account id. */
  let chatOwner = '';
  /** The world to go straight into, once logged in. */
  let wanted = readWorldFromUrl();
  // Also drops a name that no world can have.
  setWorldInUrl(wanted);
  for (;;) {
    hideLoading();
    if (!account) {
      chat.hide();
      account = await showLogin(api, notice);
      notice = '';
    }
    if (!account.username) {
      account = await showUsername(api);
      if (!account) notice = SIGNED_OUT;
      continue;
    }

    if (account.id !== chatOwner) chat.clear();
    chatOwner = account.id;

    // Phaser is most of the download: get it while the player is typing.
    const game = import('./playWorld');
    // Handled below, once it is needed.
    game.catch(() => {});
    let visit: Awaited<ReturnType<typeof WorldConnection.open>>;
    if (wanted) {
      worldName = wanted;
      wanted = '';
      showLoading();
      try {
        visit = await WorldConnection.open(api, worldName);
      } catch (error) {
        if (error instanceof SignedOutError) {
          account = undefined;
          notice = SIGNED_OUT;
          wanted = worldName;
        } else {
          console.warn('Could not enter the world in the address', error);
          homeNotice = error instanceof ApiError ? error.message : 'Could not enter the world.';
          setWorldInUrl('');
        }
        continue;
      }
    } else {
      const home = showHome(api, account, worldName, homeNotice);
      chat.showAtHome();
      const result = await home;
      homeNotice = '';
      if (result.type !== 'enter') {
        account = undefined;
        worldName = '';
        chatOwner = '';
        if (result.type === 'signedOut') notice = SIGNED_OUT;
        continue;
      }
      worldName = result.worldName;
      visit = result;
    }

    showLoading();
    setLoadingProgress(LOADING_STEPS.connected);
    setWorldInUrl(worldName);
    const { playWorld } = await game;
    setLoadingProgress(LOADING_STEPS.downloaded);
    const reason = await playWorld(api, visit.connection, visit.snapshot, chat);
    if (typeof reason === 'object') {
      wanted = reason.goTo;
    } else if (reason === 'signedOut' || reason === 'passwordChanged') {
      // The address keeps the world: logging in again leads back to it.
      account = undefined;
      notice = SIGNED_OUT;
      wanted = worldName;
    } else {
      setWorldInUrl('');
      if (reason !== 'left') homeNotice = END_NOTICES[reason];
    }
  }
}

/** Asks to try again for as long as the server can't be reached. */
async function restoreSession(): Promise<Account | undefined> {
  try {
    return await api.restoreSession();
  } catch (error) {
    console.warn('Could not restore the session', error);
  }
  hideLoading();
  return new Promise((resolve) => {
    const screen = new Screen("Can't reach the server");
    screen.addSubmit('Try again', async () => {
      const account = await api.restoreSession();
      screen.close();
      resolve(account);
    });
  });
}

run().catch((error: unknown) => {
  console.error(error);
  showLoadingProblem('Something went wrong. Please reload the page.');
});
