import type { Request, Response } from 'express';
import type { FriendListsReturn } from '@/interfaces/IFriend';
import { friendOrchestration } from '@/orchestration';
import { friendService } from '@/services';
import { respondWithError } from '@/utils/httpErrors';

class FriendController {
  static async getLists(req: Request, res: Response) {
    return await respond(res, 'Friends fetched', friendService.getLists(req.user!.accountId));
  }

  static async sendRequest(req: Request, res: Response) {
    return await respond(res, 'Request sent', friendOrchestration.sendRequest(req.user!, req.body.username));
  }

  static async acceptRequest(req: Request, res: Response) {
    return await respond(res, 'Request accepted', friendOrchestration.acceptRequest(req.user!, req.body.accountId));
  }

  static async declineRequest(req: Request, res: Response) {
    return await respond(res, 'Request declined', friendOrchestration.declineRequest(req.user!, req.body.accountId));
  }

  static async removeFriend(req: Request, res: Response) {
    return await respond(res, 'Friend removed', friendOrchestration.removeFriend(req.user!, req.body.accountId));
  }
}

async function respond(res: Response, message: string, lists: Promise<FriendListsReturn>) {
  try {
    return res.json({ status: 'success', message, userMessage: '', data: await lists });
  } catch (e) {
    return respondWithError(res, e);
  }
}

export default FriendController;
