import cookieParser from 'cookie-parser';
import express from 'express';
import { env } from '@/config/env';
import { sequelize } from '@/models';
import { worldServer } from '@/realtime';
import { acceptConnections } from '@/realtime/connections';
import rootRouter from '@/routes';
import { errorHandler } from '@/utils/httpErrors';
import { apiLimiter } from '@/utils/rateLimit';

const app = express();

app.disable('x-powered-by');
// Behind a proxy on this machine (Vite during development): take the client IP from X-Forwarded-For
app.set('trust proxy', 'loopback');

app.use('/api', apiLimiter);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', async (_req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Health check: no database', error);
    res.status(503).json({ status: 'failed', database: 'disconnected' });
  }
});
app.use('/api', rootRouter);
app.use('/api', (_req, res) => {
  res.status(404).json({ status: 'failed', message: 'Not found', userMessage: '404' });
});
app.use(errorHandler);

sequelize
  .authenticate()
  .then(() => console.log('Connected to the database'))
  .catch((error: unknown) => console.warn('No database connection (is it running? npm run db:up)', error));

const server = app.listen(env.PORT, () => console.log(`Server is running on http://localhost:${env.PORT}`));

const io = acceptConnections(server, worldServer);
worldServer.start();

const stop = async () => {
  // Also closes the HTTP server
  await io.close();
  await worldServer.stop();
  await sequelize.close();
};
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    stop()
      .catch((error: unknown) => console.error('Could not stop cleanly', error))
      .finally(() => process.exit());
  });
}
