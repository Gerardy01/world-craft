import type { AccessTokenBody } from '@/interfaces/IAuth';

declare global {
  namespace Express {
    interface Request {
      /** Set by the `authenticate` middleware */
      user?: AccessTokenBody;
    }
  }
}

export {};
