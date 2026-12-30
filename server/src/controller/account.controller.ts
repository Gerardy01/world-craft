import type { Request, Response } from 'express';
import { authOrchestration } from '@/orchestration';
import { accountService } from '@/services';
import { respondWithError } from '@/utils/httpErrors';

class AccountController {
  static async getAccount(req: Request, res: Response) {
    try {
      const data = await accountService.getAccountById(req.user!.accountId);
      return res.json({ status: 'success', message: 'Account fetched', userMessage: '', data });
    } catch (e) {
      return respondWithError(res, e);
    }
  }

  static async updateUsername(req: Request, res: Response) {
    try {
      const data = await authOrchestration.updateUsername(req.user!.accountId, req.body.username);
      return res.json({ status: 'success', message: 'Username updated', userMessage: '', data });
    } catch (e) {
      return respondWithError(res, e);
    }
  }
}

export default AccountController;
