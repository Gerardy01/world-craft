import './hudColumn.css';

/** Puts a column in the top right corner of the screen, for round buttons to be added to. */
export function createHudColumn(): HTMLElement {
  const column = document.createElement('div');
  column.className = 'hud-column';
  document.body.append(column);
  return column;
}
