/** Puts a text field in a form, for Enter: a dialog over the game doesn't get to see any keys (see `openModal`). */
export function createForm(input: HTMLInputElement, onEnter: () => void): HTMLFormElement {
  const form = document.createElement('form');
  form.noValidate = true;
  form.append(input);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onEnter();
  });
  return form;
}
