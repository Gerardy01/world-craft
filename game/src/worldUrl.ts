// The world the player is in is part of the address, as ?world=NAME. So opening or
// reloading that address goes straight back into it.

const PARAM = 'world';

/** The world named in the address, in uppercase. Empty if there is none, or it can't be one. */
export function readWorldFromUrl(): string {
  const name = new URLSearchParams(location.search).get(PARAM) ?? '';
  return /^[A-Za-z0-9]{1,24}$/.test(name) ? name.toUpperCase() : '';
}

/** Puts a world in the address, or takes it out with an empty name. */
export function setWorldInUrl(name: string): void {
  const url = new URL(location.href);
  if (name) url.searchParams.set(PARAM, name);
  else url.searchParams.delete(PARAM);
  // Replaces the current page in the history, so that "back" isn't filled with worlds.
  history.replaceState(history.state, '', url);
}
