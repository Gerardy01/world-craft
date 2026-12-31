import { WRENCH_ICON } from './icons';
import './wrenchButton.css';

/** The small button in the world to use the wrench on something. `name` is what on. */
export function createWrenchButton(name: string, onPress: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'wrench-button';
  button.ariaLabel = `Wrench ${name}`;
  button.innerHTML = `<svg viewBox="0 0 24 24">${WRENCH_ICON}</svg>`;
  button.addEventListener('click', () => {
    // Otherwise the button keeps focus and Space (jump) would press it again.
    button.blur();
    onPress();
  });
  return button;
}
