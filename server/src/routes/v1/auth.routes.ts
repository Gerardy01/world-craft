import { Router } from 'express';
import AuthController from '@/controller/auth.controller';
import {
  ForgotPasswordSchema,
  LoginSchema,
  ResendOtpSchema,
  ResetPasswordSchema,
  VerifyOtpSchema,
} from '@/schema/auth.schema';
import { validateRequest } from '@/utils/middleware';
import {
  forgotPasswordEmailLimiter,
  forgotPasswordLimiter,
  loginLimiter,
  resendOtpLimiter,
  resetPasswordLimiter,
  verifyOtpLimiter,
} from '@/utils/rateLimit';

const authRoutes = Router();

authRoutes.post('/login', loginLimiter, validateRequest(LoginSchema), AuthController.login);
authRoutes.post('/verify-otp', verifyOtpLimiter, validateRequest(VerifyOtpSchema), AuthController.verifyOtp);
authRoutes.post('/resend-otp', resendOtpLimiter, validateRequest(ResendOtpSchema), AuthController.resendOtp);
authRoutes.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validateRequest(ForgotPasswordSchema),
  forgotPasswordEmailLimiter,
  AuthController.forgotPassword
);
authRoutes.post(
  '/reset-password',
  resetPasswordLimiter,
  validateRequest(ResetPasswordSchema),
  AuthController.resetPassword
);
authRoutes.post('/token', AuthController.refresh);
authRoutes.post('/logout', AuthController.logout);

export default authRoutes;
