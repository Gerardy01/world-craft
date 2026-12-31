import { rateLimit, type Options } from 'express-rate-limit';

const MINUTE = 60 * 1000;

/** Counts requests per client IP, in memory: the counts reset when the server restarts */
const createLimiter = (windowMs: number, limit: number, options: Partial<Options> = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { status: 'failed', message: 'Too many requests', userMessage: '429' },
    ...options,
  });

// Everything under /api
export const apiLimiter = createLimiter(MINUTE, 600);

// Only failed attempts count, to slow down guessing passwords and codes
export const loginLimiter = createLimiter(15 * MINUTE, 10, { skipSuccessfulRequests: true });
export const verifyOtpLimiter = createLimiter(15 * MINUTE, 10, { skipSuccessfulRequests: true });
export const resetPasswordLimiter = createLimiter(15 * MINUTE, 10, { skipSuccessfulRequests: true });

// These send email or create accounts
export const resendOtpLimiter = createLimiter(15 * MINUTE, 5);
export const forgotPasswordLimiter = createLimiter(15 * MINUTE, 10);
// Per email address, whoever asks: every new code allows a few more guesses, and fills an inbox.
// After `validateRequest`, which makes the address lowercase.
export const forgotPasswordEmailLimiter = createLimiter(60 * MINUTE, 5, {
  keyGenerator: (req) => req.body.email,
});
export const createAccountLimiter = createLimiter(60 * MINUTE, 5);

// Per account: someone who is declined may ask again, but not all the time. After `authenticate`.
export const friendRequestLimiter = createLimiter(5 * MINUTE, 60, {
  keyGenerator: (req) => req.user!.accountId,
});
