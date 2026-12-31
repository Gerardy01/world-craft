import { Router } from 'express';
import accountRoutes from '@/routes/v1/account.routes';
import authRoutes from '@/routes/v1/auth.routes';
import friendRoutes from '@/routes/v1/friend.routes';
import modRoutes from '@/routes/v1/mod.routes';

const v1Api = Router();

v1Api.use('/', authRoutes);
v1Api.use('/account', accountRoutes);
v1Api.use('/friends', friendRoutes);
v1Api.use('/mod', modRoutes);

export default v1Api;
