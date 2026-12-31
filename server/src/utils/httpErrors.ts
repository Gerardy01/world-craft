import type { NextFunction, Request, Response } from 'express';
import { AppError } from '@/utils/exceptions';

/** Turns a thrown error into the response envelope. */
export function respondWithError(res: Response, error: unknown): Response {
  if (error instanceof AppError) {
    return res.status(error.status).json({ status: 'failed', message: error.message, userMessage: error.code });
  }

  console.error(error);
  return res.status(500).json({ status: 'failed', message: 'Internal server error', userMessage: '500' });
}

/** For what goes wrong before a controller is reached, like a body that isn't JSON. */
export function errorHandler(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(error);
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return res.status(status).json({ status: 'failed', message: 'Invalid request', userMessage: '' });
  }
  return respondWithError(res, error);
}
