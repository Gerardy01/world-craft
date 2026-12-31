import { emailProvider, hashProvider, jwtProvider } from '@/provider';
import {
  accountRepository,
  itemRepository,
  otpAuthRepository,
  refreshTokenRepository,
  worldRepository,
} from '@/repositories';
import { AccountService } from '@/services/account.service';
import { AuthService } from '@/services/auth.service';
import { ItemService } from '@/services/item.service';
import { NotificationService } from '@/services/notification.service';
import { ProgressService } from '@/services/progress.service';
import { WorldService } from '@/services/world.service';

export const accountService = new AccountService(accountRepository, hashProvider);
export const authService = new AuthService(otpAuthRepository, refreshTokenRepository, jwtProvider);
export const itemService = new ItemService(itemRepository);
export const notificationService = new NotificationService(emailProvider);
export const progressService = new ProgressService(worldRepository, itemRepository);
export const worldService = new WorldService(worldRepository);
