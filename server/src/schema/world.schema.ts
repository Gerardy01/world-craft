import { z } from 'zod';
import { WORLD_NAME_MAX_LENGTH } from '@/constants/world';

/** Letters and numbers. Saved and looked up in uppercase, however it was typed. */
export const WorldNameSchema = z
  .string()
  .min(1)
  .max(WORLD_NAME_MAX_LENGTH)
  .regex(/^[A-Za-z0-9]*$/)
  .transform((name) => name.toUpperCase());
