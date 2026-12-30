import { Router } from 'express';
import AccountController from '@/controller/account.controller';
import AuthController from '@/controller/auth.controller';
import { CreateAccountSchema, UpdateUsernameSchema } from '@/schema/account.schema';
import { authenticate, validateRequest } from '@/utils/middleware';
import { createAccountLimiter } from '@/utils/rateLimit';

const accountRoutes = Router();

accountRoutes.post('/', createAccountLimiter, validateRequest(CreateAccountSchema), AuthController.register);
accountRoutes.get('/me', authenticate, AccountController.getAccount);
accountRoutes.patch('/username', authenticate, validateRequest(UpdateUsernameSchema), AccountController.updateUsername);

export default accountRoutes;
