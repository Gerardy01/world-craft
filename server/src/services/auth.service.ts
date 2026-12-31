import crypto from 'crypto';
import type { AccessTokenBody, OtpPurpose, ResetTokenBody, VerificationTokenBody } from '@/interfaces/IAuth';
import type { IJwtProvider } from '@/provider/jwt.provider';
import type { IOtpAuthRepository } from '@/repositories/otpAuth.repository';
import type { IRefreshTokenRepository } from '@/repositories/refreshToken.repository';
import { NotValid, Unauthorized } from '@/utils/exceptions';

const OTP_LIFETIME = 10 * 60 * 1000;
/** Wrong guesses before a code stops working */
const OTP_MAX_ATTEMPTS = 5;
export const REFRESH_TOKEN_LIFETIME = 7 * 24 * 60 * 60 * 1000;
/** Devices an account can be signed in on. One more signs out the one that was away the longest. */
const MAX_REFRESH_TOKENS = 5;
/**
 * A replaced refresh token is still accepted this long, in ms. Two tabs may refresh at the same
 * moment, and a phone may lose the answer and try again.
 */
const ROTATION_GRACE = 30 * 1000;

export interface IAuthService {
  createOtp(email: string, purpose: OtpPurpose): Promise<number>;
  verifyOtp(email: string, purpose: OtpPurpose, code: number): Promise<void>;
  generateVerificationToken(accountId: string): string;
  /** Returns the account id */
  readVerificationToken(token: string): string;
  generateResetToken(email: string): string;
  /** Returns the email */
  readResetToken(token: string): string;
  generateAccessToken(account: { id: string; username: string | null }): string;
  createRefreshToken(accountId: string, userAgent?: string): Promise<string>;
  /** Without a new `refreshToken` if the browser should already have it */
  rotateRefreshToken(token: string): Promise<{ accountId: string; refreshToken?: string }>;
  removeRefreshToken(token: string): Promise<void>;
  /** Signs the account out everywhere */
  removeAllRefreshTokens(accountId: string): Promise<void>;
}

export class AuthService implements IAuthService {
  constructor(
    private otpAuthRepository: IOtpAuthRepository,
    private refreshTokenRepository: IRefreshTokenRepository,
    private jwtProvider: IJwtProvider
  ) {}

  async createOtp(email: string, purpose: OtpPurpose): Promise<number> {
    const code = crypto.randomInt(100000, 1000000);
    await this.otpAuthRepository.save(email, purpose, code, new Date(Date.now() + OTP_LIFETIME));
    return code;
  }

  async verifyOtp(email: string, purpose: OtpPurpose, code: number): Promise<void> {
    const otp = await this.otpAuthRepository.takeAttempt(email, purpose, OTP_MAX_ATTEMPTS);
    if (otp?.code !== code || !(await this.otpAuthRepository.remove(email, purpose, code))) {
      throw new NotValid('Invalid or expired code', 'AUTH004');
    }
  }

  generateVerificationToken(accountId: string): string {
    const body: VerificationTokenBody = { type: 'verification', accountId };
    return this.jwtProvider.sign(body, '15m');
  }

  readVerificationToken(token: string): string {
    const body = this.jwtProvider.verify<VerificationTokenBody>(token);
    if (body?.type !== 'verification' || !body.accountId) {
      throw new NotValid('Verification token is invalid or expired', 'AUTH005');
    }
    return body.accountId;
  }

  generateResetToken(email: string): string {
    const body: ResetTokenBody = { type: 'password_reset', email };
    return this.jwtProvider.sign(body, '15m');
  }

  readResetToken(token: string): string {
    const body = this.jwtProvider.verify<ResetTokenBody>(token);
    if (body?.type !== 'password_reset' || !body.email) {
      throw new NotValid('Reset token is invalid or expired', 'AUTH005');
    }
    return body.email;
  }

  generateAccessToken({ id, username }: { id: string; username: string | null }): string {
    const body: AccessTokenBody = { type: 'access', accountId: id, username };
    return this.jwtProvider.sign(body, '15m');
  }

  async createRefreshToken(accountId: string, userAgent?: string): Promise<string> {
    await this.refreshTokenRepository.removeExpired(accountId);

    const token = this.newToken();
    await this.refreshTokenRepository.create({
      account_id: accountId,
      token_hash: this.hash(token),
      expires_at: this.newExpiry(),
      user_agent: userAgent ?? null,
    });
    // Afterwards, so that logins at the same moment can't end up with more
    await this.refreshTokenRepository.removeOldest(accountId, MAX_REFRESH_TOKENS);
    return token;
  }

  async rotateRefreshToken(token: string): Promise<{ accountId: string; refreshToken?: string }> {
    const refreshToken = this.newToken();
    const rotated = await this.refreshTokenRepository.rotate(
      this.hash(token),
      this.hash(refreshToken),
      this.newExpiry()
    );
    if (rotated) return { accountId: rotated.account_id, refreshToken };

    const replaced = await this.refreshTokenRepository.findOneByPreviousTokenHash(this.hash(token));
    if (replaced?.rotated_at) {
      if (Date.now() - replaced.rotated_at.getTime() < ROTATION_GRACE) return { accountId: replaced.account_id };
      // An old token turning up means that somebody has a copy: sign that device out
      await this.refreshTokenRepository.remove(replaced);
    }
    throw new Unauthorized('Invalid or expired refresh token', 'AUTH007');
  }

  async removeRefreshToken(token: string): Promise<void> {
    await this.refreshTokenRepository.removeByTokenHash(this.hash(token));
  }

  async removeAllRefreshTokens(accountId: string): Promise<void> {
    await this.refreshTokenRepository.removeAll(accountId);
  }

  private newToken(): string {
    return crypto.randomBytes(32).toString('base64url');
  }

  private newExpiry(): Date {
    return new Date(Date.now() + REFRESH_TOKEN_LIFETIME);
  }

  private hash(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
