import { ApiError, type Account, type ApiClient, type SentCode } from '../../api/ApiClient';
import { Screen } from './Screen';

const CODE_LENGTH = 6;
/** Time between two emails, in seconds. */
const RESEND_DELAY = 30;
const PASSWORD_RULES = '8 or more, with letters and numbers';

/** An emailed code that the player still has to type in. */
interface PendingCode extends SentCode {
  purpose: 'login' | 'reset';
}

/**
 * Kept in the browser's storage: phones often reload the page when the player comes
 * back from their email app.
 */
const PENDING_KEY = 'pendingCode';

function loadPending(): PendingCode | undefined {
  try {
    return (JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as PendingCode | null) ?? undefined;
  } catch {
    return undefined;
  }
}

function savePending(pending: PendingCode): void {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

/** Logging in, registering or resetting the password, up to and including the emailed code. */
export async function showLogin(api: ApiClient, notice = ''): Promise<Account> {
  let message = notice;
  for (;;) {
    let pending = loadPending();
    if (!pending) {
      pending = await requestCode(api, message);
      savePending(pending);
    }
    const result = await (pending.purpose === 'login' ? askCode(api, pending) : askNewPassword(api, pending));
    sessionStorage.removeItem(PENDING_KEY);
    if (typeof result !== 'string') return result;
    message = result;
  }
}

type FormName = 'login' | 'register' | 'forgot';
/** The player wants another form. `identifier` is what they typed so far. */
type Switch = { form: FormName; identifier: string };

/** Everything before the code. Lets the player go back and forth between the forms. */
async function requestCode(api: ApiClient, notice: string): Promise<PendingCode> {
  const forms = { login: loginForm, register: registerForm, forgot: forgotForm };
  let current: Switch = { form: 'login', identifier: '' };
  let message = notice;
  for (;;) {
    const result: PendingCode | Switch = await forms[current.form](api, current.identifier, message);
    if ('token' in result) return result;
    current = result;
    message = '';
  }
}

function loginForm(api: ApiClient, value: string, notice: string): Promise<PendingCode | Switch> {
  return new Promise((resolve) => {
    const screen = new Screen('Log in');
    const identifier = screen.addField({ label: 'Email or username', autocomplete: 'username', value });
    const password = screen.addField({ label: 'Password', type: 'password', autocomplete: 'current-password' });
    const finish = (result: PendingCode | Switch) => {
      screen.close();
      resolve(result);
    };
    screen.addSubmit('Log in', async () =>
      finish({ purpose: 'login', ...(await api.login(identifier.value, password.value)) }),
    );
    screen.addLink('Forgot password?', () => finish({ form: 'forgot', identifier: identifier.value }));
    screen.addLink('Create an account', () => finish({ form: 'register', identifier: identifier.value }));
    screen.showError(notice);
  });
}

function registerForm(api: ApiClient, value: string): Promise<PendingCode | Switch> {
  return new Promise((resolve) => {
    const screen = new Screen('Create account');
    const email = screen.addField({ label: 'Email', type: 'email', autocomplete: 'email', value });
    const password = screen.addField({
      label: `Password (${PASSWORD_RULES})`,
      type: 'password',
      autocomplete: 'new-password',
    });
    const confirmation = screen.addField({
      label: 'Confirm password',
      type: 'password',
      autocomplete: 'new-password',
    });
    const finish = (result: PendingCode | Switch) => {
      screen.close();
      resolve(result);
    };
    screen.addSubmit('Create account', async () => {
      // Only against typing mistakes, so the server has no need for it
      if (password.value !== confirmation.value) {
        screen.showError("The passwords don't match.");
        return;
      }
      finish({ purpose: 'login', ...(await api.register(email.value, password.value)) });
    });
    screen.addLink('I already have an account', () => finish({ form: 'login', identifier: email.value }));
  });
}

function forgotForm(api: ApiClient, value: string): Promise<PendingCode | Switch> {
  return new Promise((resolve) => {
    const screen = new Screen('Forgot password');
    screen.addText('We will email you a code to set a new password.');
    const email = screen.addField({
      label: 'Email',
      type: 'email',
      autocomplete: 'email',
      // A username can't be used here
      value: value.includes('@') ? value : '',
    });
    const finish = (result: PendingCode | Switch) => {
      screen.close();
      resolve(result);
    };
    screen.addSubmit('Send code', async () =>
      finish({ purpose: 'reset', ...(await api.forgotPassword(email.value)) }),
    );
    screen.addLink('Back to log in', () => finish({ form: 'login', identifier: email.value || value }));
  });
}

/** Resolves to the account, or to a message if the player has to start over. */
function askCode(api: ApiClient, pending: PendingCode): Promise<Account | string> {
  return new Promise((resolve) => {
    const screen = new CodeScreen('Check your email', resolve);
    screen.addText(`We sent a code of ${CODE_LENGTH} digits to ${pending.email}.`);
    const code = screen.addCode();
    screen.addSubmit('Continue', () =>
      screen.useCode(code, async (value) => screen.finish(await api.verifyCode(pending.token, value))),
    );
    code.addEventListener('input', () => {
      if (code.value.length === CODE_LENGTH) screen.form.requestSubmit();
    });
    screen.addResend(() => api.resendCode(pending.token));
    screen.addLink('Back', () => screen.finish(''));
    code.focus();
  });
}

/** Like `askCode`, for a forgotten password. */
function askNewPassword(api: ApiClient, pending: PendingCode): Promise<Account | string> {
  return new Promise((resolve) => {
    const screen = new CodeScreen('Set a new password', resolve);
    // The server doesn't tell which emails have an account.
    screen.addText(`If ${pending.email} has an account, we sent it a code of ${CODE_LENGTH} digits.`);
    const code = screen.addCode();
    const password = screen.addField({
      label: `New password (${PASSWORD_RULES})`,
      type: 'password',
      autocomplete: 'new-password',
    });
    let { token } = pending;
    screen.addSubmit('Change password', () =>
      screen.useCode(code, async (value) => screen.finish(await api.resetPassword(token, value, password.value))),
    );
    screen.addResend(async () => {
      const sent = await api.forgotPassword(pending.email);
      token = sent.token;
      savePending({ ...pending, token });
    });
    screen.addLink('Back', () => screen.finish(''));
    code.focus();
  });
}

/** A screen that asks for an emailed code. */
class CodeScreen extends Screen {
  private readonly onFinish: (result: Account | string) => void;
  private timer?: ReturnType<typeof setInterval>;

  constructor(title: string, onFinish: (result: Account | string) => void) {
    super(title);
    this.onFinish = onFinish;
  }

  /** With the account, or with a message if the player has to start over. */
  finish(result: Account | string): void {
    clearInterval(this.timer);
    this.close();
    this.onFinish(result);
  }

  addCode(): HTMLInputElement {
    const input = this.addField({
      label: 'Code',
      autocomplete: 'one-time-code',
      inputMode: 'numeric',
      // Not limited to 6, so that pasting a code with spaces around or in it works.
      maxLength: 20,
    });
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    });
    return input;
  }

  /** Runs `action` with the typed code, if that is complete. */
  async useCode(input: HTMLInputElement, action: (code: number) => Promise<void>): Promise<void> {
    if (input.value.length !== CODE_LENGTH) {
      this.showError(`The code has ${CODE_LENGTH} digits.`);
      return;
    }
    await this.orStartOver(async () => {
      try {
        await action(Number(input.value));
      } catch (error) {
        if (error instanceof ApiError && error.code === 'AUTH004') input.value = '';
        throw error;
      }
    });
  }

  /** Button for another email, with a countdown until it can be used. */
  addResend(send: () => Promise<void>): void {
    const label = 'Send a new code';
    const button = this.addSecondary(label, () =>
      this.orStartOver(async () => {
        await send();
        startCountdown();
      }),
    );
    const startCountdown = () => {
      const end = Date.now() + RESEND_DELAY * 1000;
      const update = () => {
        const seconds = Math.ceil((end - Date.now()) / 1000);
        button.disabled = seconds > 0;
        button.textContent = seconds > 0 ? `${label} (${seconds}s)` : label;
        if (seconds <= 0) clearInterval(this.timer);
      };
      clearInterval(this.timer);
      this.timer = setInterval(update, 500);
      update();
    };
    startCountdown();
  }

  /** Starts over if the token has expired; other errors are shown on the screen. */
  private async orStartOver(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'AUTH005') throw error;
      this.finish(error.message);
    }
  }
}
