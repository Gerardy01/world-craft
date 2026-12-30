import fs from 'fs';
import path from 'path';
import type { OtpPurpose } from '@/interfaces/IAuth';
import type { IEmailProvider } from '@/provider/email.provider';

const OTP_TEXTS: Record<OtpPurpose, { name: string; warning: string }> = {
  login: {
    name: 'login code',
    warning: 'If you did not try to log in, someone else knows your password: do not share this code.',
  },
  password_reset: {
    name: 'password reset code',
    warning: 'If you did not ask for this, you can ignore this email. Do not share this code.',
  },
};

export interface INotificationService {
  /** Doesn't wait for the email to be sent */
  sendOtp(email: string, purpose: OtpPurpose, code: number): void;
}

export class NotificationService implements INotificationService {
  private otpTemplate = fs.readFileSync(path.resolve(__dirname, '../templates/otp.html'), 'utf-8');

  constructor(private emailProvider: IEmailProvider) {}

  sendOtp(email: string, purpose: OtpPurpose, code: number): void {
    const { name, warning } = OTP_TEXTS[purpose];
    this.emailProvider
      .sendEmail({
        to: email,
        subject: `Your World Craft ${name}`,
        text: `Your World Craft ${name} is ${code}. It expires in 10 minutes. ${warning}`,
        html: this.otpTemplate
          .replaceAll('{{name}}', name)
          .replaceAll('{{code}}', String(code))
          .replaceAll('{{warning}}', warning),
      })
      .catch((error: unknown) => console.error('Could not send a code', error));
  }
}
