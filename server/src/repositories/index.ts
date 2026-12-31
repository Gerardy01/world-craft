import { AccountRepository } from '@/repositories/account.repository';
import { FriendRepository } from '@/repositories/friend.repository';
import { ItemRepository } from '@/repositories/item.repository';
import { OtpAuthRepository } from '@/repositories/otpAuth.repository';
import { RefreshTokenRepository } from '@/repositories/refreshToken.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { WorldRepository } from '@/repositories/world.repository';

export const accountRepository = new AccountRepository();
export const friendRepository = new FriendRepository();
export const itemRepository = new ItemRepository();
export const otpAuthRepository = new OtpAuthRepository();
export const refreshTokenRepository = new RefreshTokenRepository();
export const roleRepository = new RoleRepository();
export const worldRepository = new WorldRepository();
