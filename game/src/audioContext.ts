/**
 * What all sound goes through. Browsers keep it silent until the player touches the page.
 * It exists from the start, so that the tap on "Enter world" already counts as that touch.
 */
export const audioContext = new AudioContext();

const resume = () => {
  if (audioContext.state !== 'running') audioContext.resume().catch(() => {});
};
// Not once: phones also stop it later on, such as for a call. Capturing, so that no button can keep these for itself.
for (const event of ['touchend', 'mouseup', 'keydown']) {
  window.addEventListener(event, resume, { capture: true, passive: true });
}
