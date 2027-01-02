import { z } from 'zod';
import { SIGN_MAX_LENGTH } from '@/game/config';
import { toOneLine } from '@/schema/chat.schema';

/** One line of text, or nothing */
export const SignTextSchema = z.string().max(SIGN_MAX_LENGTH).transform(toOneLine);
