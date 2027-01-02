import { z } from 'zod';
import { CHAT_MAX_LENGTH } from '@/game/config';

/** Line breaks and the like, and what turns the direction of the text around, also of what is behind it */
const CONTROLS = /[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
/** Not only spaces and characters that don't show */
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

/** Without anything that could make it show as more than one line */
export function toOneLine(text: string): string {
  return text.replace(CONTROLS, ' ').replace(/\s+/g, ' ').trim();
}

/** One line of text */
export const ChatTextSchema = z
  .string()
  .max(CHAT_MAX_LENGTH)
  .transform(toOneLine)
  .refine((text) => VISIBLE.test(text));
