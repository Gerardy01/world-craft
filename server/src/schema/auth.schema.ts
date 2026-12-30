import { z } from 'zod';
import { EmailSchema, NewPasswordSchema } from '@/schema/account.schema';

const code = z.number().int().min(100000, 'Code must have 6 digits').max(999999, 'Code must have 6 digits');
const verificationToken = z.string().min(1, 'Verification token is required');

export const LoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or username is required').max(255),
  password: z.string().min(1, 'Password is required'),
});

export const VerifyOtpSchema = z.object({ code, verificationToken });

export const ResendOtpSchema = z.object({ verificationToken });

export const ForgotPasswordSchema = z.object({ email: EmailSchema });

export const ResetPasswordSchema = z.object({
  code,
  resetToken: z.string().min(1, 'Reset token is required'),
  newPassword: NewPasswordSchema,
});
