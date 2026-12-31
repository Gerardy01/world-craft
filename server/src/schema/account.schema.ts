import { z } from 'zod';

export const EmailSchema = z.string().trim().toLowerCase().email('Invalid email address').max(255);

export const NewPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  // bcrypt ignores everything after 72 bytes
  .refine((password) => Buffer.byteLength(password) <= 72, 'Password is too long')
  .refine((password) => /[A-Za-z]/.test(password) && /\d/.test(password), 'Password must contain letters and numbers');

export const CreateAccountSchema = z.object({ email: EmailSchema, password: NewPasswordSchema });

/** Never looks like an email, because players can sign in with either */
export const UsernameSchema = z
  .string()
  .regex(/^[A-Za-z0-9_]{3,20}$/, 'Username must be 3 to 20 letters, numbers or underscores');

export const UpdateUsernameSchema = z.object({ username: UsernameSchema });
