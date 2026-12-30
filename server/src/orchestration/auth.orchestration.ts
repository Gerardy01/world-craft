import type { AccountReturn, CreateAccountDTO } from '@/interfaces/IAccount';
import type {
  AccessTokenReturn,
  ForgotPasswordDTO,
  LoginDTO,
  OtpPurpose,
  ResetPasswordDTO,
  ResetTokenReturn,
  SessionReturn,
  VerificationTokenReturn,
  VerifyOtpDTO,
} from '@/interfaces/IAuth';
import type { WorldServer } from '@/realtime/WorldServer';
import type { IAccountService } from '@/services/account.service';
import type { IAuthService } from '@/services/auth.service';
import type { INotificationService } from '@/services/notification.service';

export interface IAuthOrchestration {
  /** Registering and logging in both end with the emailed code, see `verifyOtp` */
  register(data: CreateAccountDTO): Promise<VerificationTokenReturn>;
  login(data: LoginDTO): Promise<VerificationTokenReturn>;
  resendOtp(verificationToken: string): Promise<void>;
  verifyOtp(data: VerifyOtpDTO, userAgent?: string): Promise<SessionReturn>;
  /** Answers the same whether or not there is an account with this email. Call it again for a new code. */
  forgotPassword(data: ForgotPasswordDTO): Promise<ResetTokenReturn>;
  /** Sets a new password, signs out every device, and signs in this one */
  resetPassword(data: ResetPasswordDTO, userAgent?: string): Promise<SessionReturn>;
  refresh(refreshToken: string): Promise<SessionReturn>;
  logout(refreshToken: string): Promise<void>;
  updateUsername(accountId: string, username: string): Promise<{ account: AccountReturn } & AccessTokenReturn>;
}

export class AuthOrchestration implements IAuthOrchestration {
  constructor(
    private accountService: IAccountService,
    private authService: IAuthService,
    private notificationService: INotificationService,
    private worldServer: Pick<WorldServer, 'kick'>
  ) {}

  async register(data: CreateAccountDTO): Promise<VerificationTokenReturn> {
    return await this.startVerification(await this.accountService.createAccount(data));
  }

  async login({ identifier, password }: LoginDTO): Promise<VerificationTokenReturn> {
    return await this.startVerification(await this.accountService.checkCredentials(identifier, password));
  }

  async resendOtp(verificationToken: string): Promise<void> {
    const accountId = this.authService.readVerificationToken(verificationToken);
    await this.sendOtp((await this.accountService.getAccountById(accountId)).email, 'login');
  }

  async verifyOtp({ code, verificationToken }: VerifyOtpDTO, userAgent?: string): Promise<SessionReturn> {
    const accountId = this.authService.readVerificationToken(verificationToken);
    const account = await this.accountService.getAccountById(accountId);
    await this.authService.verifyOtp(account.email, 'login', code);
    return await this.startSession(account, userAgent);
  }

  async forgotPassword({ email }: ForgotPasswordDTO): Promise<ResetTokenReturn> {
    const account = await this.accountService.findAccountByEmail(email);
    if (account) await this.sendOtp(account.email, 'password_reset');
    return { resetToken: this.authService.generateResetToken(email) };
  }

  async resetPassword({ code, resetToken, newPassword }: ResetPasswordDTO, userAgent?: string): Promise<SessionReturn> {
    const email = this.authService.readResetToken(resetToken);
    // Without an account there is no code either, so this fails the same way as a wrong code
    await this.authService.verifyOtp(email, 'password_reset', code);
    const account = await this.accountService.findAccountByEmail(email);
    if (!account) throw new Error('There was a reset code for an account that does not exist');

    await this.accountService.updatePassword(account.id, newPassword);
    await this.authService.removeAllRefreshTokens(account.id);
    this.worldServer.kick(account.id, 'passwordChanged');
    return await this.startSession(account, userAgent);
  }

  async refresh(token: string): Promise<SessionReturn> {
    const { accountId, refreshToken } = await this.authService.rotateRefreshToken(token);
    const account = await this.accountService.getAccountById(accountId);
    return { accessToken: this.authService.generateAccessToken(account), refreshToken };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.authService.removeRefreshToken(refreshToken);
  }

  /** The access token holds the username, so a change comes with a new one */
  async updateUsername(accountId: string, username: string) {
    const account = await this.accountService.updateUsername(accountId, username);
    return { account, accessToken: this.authService.generateAccessToken(account) };
  }

  private async startSession(account: AccountReturn, userAgent?: string): Promise<SessionReturn> {
    return {
      accessToken: this.authService.generateAccessToken(account),
      refreshToken: await this.authService.createRefreshToken(account.id, userAgent),
    };
  }

  private async startVerification({ id, email }: AccountReturn): Promise<VerificationTokenReturn> {
    await this.sendOtp(email, 'login');
    return { verificationToken: this.authService.generateVerificationToken(id), email };
  }

  private async sendOtp(email: string, purpose: OtpPurpose): Promise<void> {
    this.notificationService.sendOtp(email, purpose, await this.authService.createOtp(email, purpose));
  }
}
