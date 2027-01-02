import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import type { AccessTokenBody } from '@/interfaces/IAuth';
import { jwtProvider } from '@/provider';

/** Answers what is wrong, or returns what the schema made of it */
function validate<T>(schema: ZodType<T>, value: unknown, res: Response): T | undefined {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  res.status(400).json({
    status: 'failed',
    message: 'bad request',
    userMessage: '',
    schemaErrors: result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    })),
  });
  return undefined;
}

export const validateRequest = (schema: ZodType<object>) => (req: Request, res: Response, next: NextFunction) => {
  const body = validate(schema, req.body, res);
  if (!body) return;
  req.body = body;
  next();
};

/** Same for what is behind the `?` in the address, which ends up in `res.locals.query` */
export const validateQuery = (schema: ZodType<object>) => (req: Request, res: Response, next: NextFunction) => {
  const query = validate(schema, req.query, res);
  if (!query) return;
  res.locals.query = query;
  next();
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
