import { Router } from 'express';
import accountRoutes from '@/routes/v1/account.routes';
import authRoutes from '@/routes/v1/auth.routes';

const v1Api = Router();

v1Api.use('/', authRoutes);
v1Api.use('/account', accountRoutes);

export default v1Api;
