import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const EnvSchema = z.object({
  PORT: z.coerce.number().default(5002),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number(),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  // No default: a secret that is in the code lets anyone sign in as anyone
  JWT_SECRET: z.string().min(32),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: z.string().default('false'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default('no-reply@world-craft.local'),
});

const result = EnvSchema.safeParse(process.env);
if (!result.success) {
  const problems = result.error.issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Check server/.env (see .env.example):\n${problems.join('\n')}`);
}

/** The settings from .env, checked once at startup. */
export const env = result.data;
export const isProduction = env.NODE_ENV === 'production';
