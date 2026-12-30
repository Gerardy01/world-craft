import { literal, Op } from 'sequelize';
import type { OtpPurpose } from '@/interfaces/IAuth';
import { OtpAuth } from '@/models';

export interface IOtpAuthRepository {
  /** Replaces the earlier code for this address and purpose, if any */
  save(sendTo: string, purpose: OtpPurpose, code: number, expiresAt: Date): Promise<void>;
  /** Uses up one attempt. Null if there is no valid code or no attempts are left. */
  takeAttempt(sendTo: string, purpose: OtpPurpose, maxAttempts: number): Promise<OtpAuth | null>;
  /** Returns false if it was already gone, so a code only works once */
  remove(sendTo: string, purpose: OtpPurpose, code: number): Promise<boolean>;
}

export class OtpAuthRepository implements IOtpAuthRepository {
  async save(sendTo: string, purpose: OtpPurpose, code: number, expiresAt: Date): Promise<void> {
    await OtpAuth.upsert({ send_to: sendTo, purpose, code, attempts: 0, expires_at: expiresAt });
  }

  async takeAttempt(sendTo: string, purpose: OtpPurpose, maxAttempts: number): Promise<OtpAuth | null> {
    // Counted in the same query as the check, so parallel guesses can't get around it
    const [, rows] = await OtpAuth.update(
      { attempts: literal('attempts + 1') },
      {
        where: {
          send_to: sendTo,
          purpose,
          expires_at: { [Op.gt]: new Date() },
          attempts: { [Op.lt]: maxAttempts },
        },
        returning: true,
      }
    );
    return rows[0] ?? null;
  }

  async remove(sendTo: string, purpose: OtpPurpose, code: number): Promise<boolean> {
    return (await OtpAuth.destroy({ where: { send_to: sendTo, purpose, code } })) === 1;
  }
}
