import { CHAT_MAX_LENGTH } from '../config';
import type { PlayerTag } from '../net/protocol';
import '../ui/hudButton.css';
import { CHAT_ICON } from '../ui/icons';
import { PanelSlider } from '../ui/PanelSlider';
import { showPlayerTag } from '../ui/playerName';
import './chat.css';

/** Older lines are forgotten. */
const MAX_LINES = 200;
/** In px, as in chat.css: of a line of text, and above and below all of them. */
const LINE_HEIGHT = 18;
const LOG_PADDING = 8;
/** Lines shown while the panel is small. On a phone on its side there is less room. */
const SMALL_LINES = 3;
const SMALL_LINES_LOW = 2;
const LOW_SCREEN = 480;
/** The most of the screen's height the open panel takes. */
const MAX_OPEN_SHARE = 0.45;

/** Sends a message. Returns whether that worked. */
export type SendMessage = (text: string) => Promise<boolean>;

/**
 * What was said and who came and went in the worlds the player has been in, at the top of the screen. It slides open like the
 * inventory. Its button brings up a field to say things, until the player does something else. There is one for as long as the game runs, and the lines are only kept in here.
 */
export class Chat {
  private readonly root = document.createElement('section');
  private readonly log = document.createElement('div');
  private readonly lines = document.createElement('div');
  private readonly form = document.createElement('form');
  private readonly input = document.createElement('input');
  private readonly button = document.createElement('button');
  private readonly slider: PanelSlider;
  /** Only while in a world. */
  private send?: SendMessage;

  constructor() {
    const { root, log, lines, form, input, button } = this;
    root.className = 'chat';
    root.ariaLabel = 'Chat';
    log.className = 'chat-log';
    lines.role = 'log';
    log.append(lines);
    form.className = 'chat-form';
    input.type = 'text';
    input.placeholder = 'Say something';
    input.ariaLabel = 'Chat message';
    input.maxLength = CHAT_MAX_LENGTH;
    input.autocomplete = 'off';
    input.enterKeyHint = 'send';
    form.append(input);
    form.hidden = true;
    button.type = 'button';
    button.className = 'hud-button chat-button';
    button.ariaLabel = 'Say something';
    button.innerHTML = `<svg viewBox="0 0 24 24">${CHAT_ICON}</svg>`;
    const handle = document.createElement('button');
    handle.type = 'button';
    handle.className = 'panel-handle chat-handle';
    handle.ariaLabel = 'Chat';
    root.append(log, form, handle);
    this.slider = new PanelSlider({
      root,
      handle,
      name: 'chat',
      opens: 'down',
      parent: document.body,
      // Dragging the lines scrolls them.
      mayDrag: (target) => target === handle,
      onLevel: () => {},
    });
    this.listen();
  }

  /** Whether the player is writing a message: the field is there, with something in it. */
  get isTyping(): boolean {
    return !this.form.hidden && this.input.value.trim() !== '';
  }

  /** In a world, with the button to say something in `buttonParent`. */
  enterWorld(send: SendMessage, buttonParent: HTMLElement): void {
    this.send = send;
    buttonParent.append(this.button);
    this.show();
  }

  /** Outside of worlds, there is only what was said before. */
  showAtHome(): void {
    this.leaveWorld();
    if (this.lines.childElementCount > 0) this.show();
    else this.hide();
  }

  hide(): void {
    this.leaveWorld();
    this.root.remove();
    document.body.classList.remove('with-chat');
  }

  /** For when someone else is going to play. */
  clear(): void {
    this.lines.replaceChildren();
  }

  addMessage(tag: PlayerTag, text: string): void {
    this.addLine(tag, `: ${text}`);
  }

  /** News about a player, like that they joined. `news` follows their name. */
  addNotice(tag: PlayerTag, news: string): void {
    this.addLine(tag, ` ${news}`).className = 'chat-notice';
  }

  private addLine(tag: PlayerTag, rest: string): HTMLElement {
    const line = document.createElement('p');
    const name = document.createElement('b');
    name.textContent = tag.name;
    showPlayerTag(name, tag);
    line.append(name, rest);
    this.lines.append(line);
    while (this.lines.childElementCount > MAX_LINES) this.lines.firstElementChild!.remove();
    return line;
  }

  private leaveWorld(): void {
    this.send = undefined;
    this.input.value = '';
    this.setTyping(false);
    this.button.remove();
  }

  private show(): void {
    // Over everything that is there by now
    document.body.append(this.root);
    document.body.classList.add('with-chat');
    this.layout();
    // The latest: it starts at the bottom, see chat.css.
    this.log.scrollTop = 0;
  }

  /** Shows the field and starts typing in it, or puts it away. What is in there stays. */
  private setTyping(typing: boolean): void {
    if (this.form.hidden !== typing) return;
    this.form.hidden = !typing;
    document.body.classList.toggle('typing-chat', typing);
    // Phones only bring up their keyboard right away, while handling the tap.
    if (typing) this.input.focus();
    else this.input.blur();
  }

  private layout(): void {
    if (!this.root.isConnected) return;
    const height = window.innerHeight;
    const lines = height < LOW_SCREEN ? SMALL_LINES_LOW : SMALL_LINES;
    const small = lines * LINE_HEIGHT + LOG_PADDING;
    document.body.style.setProperty('--chat-small', `${small}px`);
    this.slider.setRange(small, Math.max(height * MAX_OPEN_SHARE - small, LINE_HEIGHT));
  }

  private listen(): void {
    const { root, form, input, button } = this;
    window.addEventListener('resize', () => this.layout());
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit();
    });
    input.addEventListener('keydown', (e) => {
      // Letters and digits are also keys of the game.
      e.stopPropagation();
      if (e.key === 'Escape') this.setTyping(false);
    });
    // Also when a phone's keyboard is put away
    input.addEventListener('blur', () => this.setTyping(false));
    button.addEventListener('click', () => this.setTyping(!!form.hidden));
    // These would take the focus from the field, which puts it away.
    for (const element of [root, button]) {
      element.addEventListener('mousedown', (e) => {
        if (e.target !== input) e.preventDefault();
      });
    }
    // Back to the game, which may keep the browser from doing this by itself.
    window.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target as Node;
        if (!root.contains(target) && !button.contains(target)) this.setTyping(false);
      },
      { capture: true },
    );
  }

  private async submit(): Promise<void> {
    const { input, send } = this;
    const text = input.value.trim();
    input.value = '';
    if (!text || !send) return;
    const sent = await send(text);
    // To try again, unless they are typing something else already
    if (!sent && this.send === send && !input.value) input.value = text;
  }
}
