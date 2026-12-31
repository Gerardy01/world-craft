/** What an emailed code may be used for */
export type OtpPurpose = 'login' | 'password_reset';

export interface LoginDTO {
  /** Email or username */
  identifier: string;
  password: string;
}

export interface VerifyOtpDTO {
  code: number;
  verificationToken: string;
}

export interface ResendOtpDTO {
  verificationToken: string;
}

export interface ForgotPasswordDTO {
  email: string;
}

export interface ResetPasswordDTO {
  code: number;
  resetToken: string;
  newPassword: string;
}

/** `type` keeps one kind of token from passing as another */
export interface AccessTokenBody {
  type: 'access';
  accountId: string;
  username: string | null;
}

export interface VerificationTokenBody {
  type: 'verification';
  accountId: string;
}

/** Holds the email, not the account: everyone gets one, so that it doesn't tell which emails have an account */
export interface ResetTokenBody {
  type: 'password_reset';
  email: string;
}

export type VerificationTokenReturn = {
  verificationToken: string;
  /** Where the code was sent */
  email: string;
};

export type ResetTokenReturn = { resetToken: string };

export type AccessTokenReturn = { accessToken: string };

export type SessionReturn = AccessTokenReturn & {
  /** Undefined if the browser already has the newest one */
  refreshToken?: string;
};
