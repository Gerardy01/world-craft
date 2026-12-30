import { env } from '@/config/env';
import { NodemailerEmailProvider } from '@/provider/email.provider';
import { BcryptHashProvider } from '@/provider/hash.provider';
import { JsonWebTokenProvider } from '@/provider/jwt.provider';

export const hashProvider = new BcryptHashProvider();
export const jwtProvider = new JsonWebTokenProvider(env.JWT_SECRET);
export const emailProvider = new NodemailerEmailProvider();
