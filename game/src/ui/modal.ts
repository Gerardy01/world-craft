/**
 * Opens a dialog over the game, which goes on behind it without getting any keys. `onClose` is
 * for the Escape key or a phone's back button. Abort `signal` when removing the dialog.
 */
export function openModal(dialog: HTMLDialogElement, onClose: () => void, signal: AbortSignal): void {
  // Letters and digits are also keys of the game, whichever part of the page they are typed in.
  window.addEventListener('keydown', (e) => e.stopImmediatePropagation(), { signal, capture: true });
  dialog.addEventListener('close', onClose, { signal });
  dialog.showModal();
}
