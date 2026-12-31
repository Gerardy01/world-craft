import { Router } from 'express';
import ModController from '@/controller/mod.controller';
import { AddItemSchema, SetAliasSchema, SetPowerSchema } from '@/schema/mod.schema';
import { authenticate, validateRequest } from '@/utils/middleware';

const modRoutes = Router();

modRoutes.use(authenticate);
modRoutes.get('/', ModController.getTools);
modRoutes.post('/power', validateRequest(SetPowerSchema), ModController.setPower);
modRoutes.post('/name', validateRequest(SetAliasSchema), ModController.setAlias);
modRoutes.post('/item', validateRequest(AddItemSchema), ModController.addItem);

export default modRoutes;
