import type { CookieOptions, Request, Response } from 'express';
import { isProduction } from '@/config/env';
import { authOrchestration } from '@/orchestration';
import { REFRESH_TOKEN_LIFETIME } from '@/services/auth.service';
import { Unauthorized } from '@/utils/exceptions';
import { respondWithError } from '@/utils/httpErrors';

const REFRESH_COOKIE = 'refreshToken';

// Out of reach of scripts in the page, and only ever sent to this API
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/api/v1',
};

function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions, maxAge: REFRESH_TOKEN_LIFETIME });
}

class AuthController {
  static async register(req: Request, res: Response) {
    try {
      const data = await authOrchestration.register(req.body);
      return res.status(201).json({ status: 'success', message: 'Account created. Code sent.', userMessage: '', data });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async login(req: Request, res: Response) {
    try {
      const data = await authOrchestration.login(req.body);
      return res.json({ status: 'success', message: 'Credentials verified. Code sent.', userMessage: '', data });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async resendOtp(req: Request, res: Response) {
    try {
      await authOrchestration.resendOtp(req.body.verificationToken);
      return res.json({ status: 'success', message: 'New code sent', userMessage: '' });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async verifyOtp(req: Request, res: Response) {
    try {
      const { accessToken, refreshToken } = await authOrchestration.verifyOtp(req.body, req.headers['user-agent']);
      if (refreshToken) setRefreshCookie(res, refreshToken);
      return res.json({ status: 'success', message: 'Signed in', userMessage: '', data: { accessToken } });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async forgotPassword(req: Request, res: Response) {
    try {
      const data = await authOrchestration.forgotPassword(req.body);
      return res.json({
        status: 'success',
        message: 'Code sent if there is an account with this email',
        userMessage: '',
        data,
      });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async resetPassword(req: Request, res: Response) {
    try {
      const { accessToken, refreshToken } = await authOrchestration.resetPassword(req.body, req.headers['user-agent']);
      if (refreshToken) setRefreshCookie(res, refreshToken);
      return res.json({ status: 'success', message: 'Password changed', userMessage: '', data: { accessToken } });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async refresh(req: Request, res: Response) {
    try {
      const token: unknown = req.cookies?.[REFRESH_COOKIE];
      if (typeof token !== 'string') throw new Unauthorized('Refresh token cookie not provided', 'AUTH006');

      const { accessToken, refreshToken } = await authOrchestration.refresh(token);
      if (refreshToken) setRefreshCookie(res, refreshToken);
      return res.json({ status: 'success', message: 'Access token refreshed', userMessage: '', data: { accessToken } });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async logout(req: Request, res: Response) {
    try {
      const token: unknown = req.cookies?.[REFRESH_COOKIE];
      if (typeof token === 'string') await authOrchestration.logout(token);
      res.clearCookie(REFRESH_COOKIE, cookieOptions);
      return res.json({ status: 'success', message: 'Signed out', userMessage: '' });
    } catch (e) {
      return respondWithError(res, e);
    }
  }
}

export default AuthController;
