import nodemailer, { type Transporter } from 'nodemailer';
import { env, isProduction } from '@/config/env';

export interface SendEmailDTO {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface IEmailProvider {
  sendEmail(data: SendEmailDTO): Promise<void>;
}

export class NodemailerEmailProvider implements IEmailProvider {
  /** Undefined without SMTP settings */
  private transporter?: Transporter;

  constructor() {
    if (!env.SMTP_USER || !env.SMTP_PASS) return;
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  }

  async sendEmail({ to, subject, text, html }: SendEmailDTO): Promise<void> {
    if (this.transporter) {
      await this.transporter.sendMail({ from: env.SMTP_FROM, to, subject, text, html });
    } else if (isProduction) {
      throw new Error('SMTP is not configured');
    } else {
      console.log(`[email, not sent] to ${to}: ${text}`);
    }
  }
}
