import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import type { AccessTokenBody } from '@/interfaces/IAuth';
import { jwtProvider } from '@/provider';

export const validateRequest = (schema: ZodType) => (req: Request, res: Response, next: NextFunction) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({
      status: 'failed',
      message: 'bad request',
      userMessage: '',
      schemaErrors: result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  req.body = result.data;
  return next();
};

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({
      status: 'failed',
      message: 'Unauthorized: No token provided',
      userMessage: 'AUTH001',
    });
  }

  const body = jwtProvider.verify<AccessTokenBody>(token);
  if (body?.type !== 'access' || !body.accountId) {
    return res.status(401).json({
      status: 'failed',
      message: 'Unauthorized: Invalid or expired token',
      userMessage: 'AUTH002',
    });
  }
  req.user = { type: 'access', accountId: body.accountId, username: body.username ?? null };
  return next();
};
