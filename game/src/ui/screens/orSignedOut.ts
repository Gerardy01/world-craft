import { SignedOutError } from '../../api/ApiClient';

/** Runs `action`, or `onSignedOut` if it turns out that the player has to log in again. */
export async function orSignedOut(action: () => Promise<void>, onSignedOut: () => void): Promise<void> {
  try {
    await action();
  } catch (error) {
    if (!(error instanceof SignedOutError)) throw error;
    onSignedOut();
  }
}
