import type { Request, Response } from 'express';
import { worldServer } from '@/realtime';
import { Forbidden } from '@/utils/exceptions';
import { respondWithError } from '@/utils/httpErrors';

class ModController {
  static async getTools(req: Request, res: Response) {
    return await respond(res, 'Mod tools fetched', worldServer.getModTools(req.user!.accountId));
  }

  static async setPower(req: Request, res: Response) {
    const { key, active } = req.body;
    return await respond(res, 'Power switched', worldServer.setPowerAnywhere(req.user!.accountId, key, active));
  }

  static async setAlias(req: Request, res: Response) {
    return await respond(res, 'Name changed', worldServer.setAliasAnywhere(req.user!.accountId, req.body.alias));
  }

  static async findItems(req: Request, res: Response) {
    return await respond(res, 'Items fetched', worldServer.findModItems(req.user!.accountId, res.locals.query));
  }

  static async addItem(req: Request, res: Response) {
    return await respond(res, 'Item added', worldServer.addItemAnywhere(req.user!.accountId, req.body.itemId));
  }

  static async addGems(req: Request, res: Response) {
    return await respond(res, 'Gems added', worldServer.addGemsAnywhere(req.user!.accountId, req.body.amount));
  }
}

/** Undefined means that the player may not do this */
async function respond(res: Response, message: string, answer: Promise<object | undefined>) {
  try {
    const data = await answer;
    if (!data) throw new Forbidden('Your role does not allow this', 'MOD001');
    return res.json({ status: 'success', message, userMessage: '', data });
  } catch (e) {
    return respondWithError(res, e);
  }
}

export default ModController;
