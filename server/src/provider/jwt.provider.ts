import jwt, { type SignOptions } from 'jsonwebtoken';

export interface IJwtProvider {
  sign(payload: object, expiresIn: SignOptions['expiresIn']): string;
  /** Undefined if the token is invalid or expired */
  verify<T extends object>(token: string): Partial<T> | undefined;
}

export class JsonWebTokenProvider implements IJwtProvider {
  constructor(private secret: string) {}

  sign(payload: object, expiresIn: SignOptions['expiresIn']): string {
    return jwt.sign(payload, this.secret, { algorithm: 'HS256', expiresIn });
  }

  verify<T extends object>(token: string): Partial<T> | undefined {
    try {
      return jwt.verify(token, this.secret, { algorithms: ['HS256'] }) as Partial<T>;
    } catch {
      return undefined;
    }
  }
}
