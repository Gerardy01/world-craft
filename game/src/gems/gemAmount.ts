import './gems.css';

/** The logo of gems. */
export function createGemIcon(): HTMLImageElement {
  const icon = document.createElement('img');
  icon.className = 'gem-icon';
  icon.src = 'ui/gems.png';
  icon.alt = 'gems';
  icon.draggable = false;
  return icon;
}

/** A number of gems, with the logo behind it. */
export function createGemAmount(amount: number): HTMLElement {
  const text = document.createElement('span');
  text.className = 'gem-amount';
  text.append(String(amount), createGemIcon());
  return text;
}
