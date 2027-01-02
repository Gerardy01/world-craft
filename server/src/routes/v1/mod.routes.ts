import { Router } from 'express';
import ModController from '@/controller/mod.controller';
import { AddGemsSchema, AddItemSchema, FindItemsSchema, SetAliasSchema, SetPowerSchema } from '@/schema/mod.schema';
import { authenticate, validateQuery, validateRequest } from '@/utils/middleware';

const modRoutes = Router();

modRoutes.use(authenticate);
modRoutes.get('/', ModController.getTools);
modRoutes.post('/power', validateRequest(SetPowerSchema), ModController.setPower);
modRoutes.post('/name', validateRequest(SetAliasSchema), ModController.setAlias);
modRoutes.get('/items', validateQuery(FindItemsSchema), ModController.findItems);
modRoutes.post('/item', validateRequest(AddItemSchema), ModController.addItem);
modRoutes.post('/gems', validateRequest(AddGemsSchema), ModController.addGems);

export default modRoutes;
