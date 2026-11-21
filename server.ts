import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDatabase } from './server/config/db.ts';
import { getEnv } from './server/config/env.ts';
import { errorHandler, notFoundHandler } from './server/middleware/errorHandler.ts';
import { apiRateLimiter } from './server/middleware/rateLimiter.ts';
import { alertRoutes } from './server/routes/alertRoutes.ts';
import { authRoutes } from './server/routes/authRoutes.ts';
import { healthRoutes } from './server/routes/healthRoutes.ts';
import { predictionRoutes } from './server/routes/predictionRoutes.ts';
import { studentRoutes } from './server/routes/studentRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const env = getEnv();
  const app = express();

  // Required for accurate client IP detection behind Cloud Run / reverse proxies
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: env.corsOrigin,
    }),
  );
  app.use(express.json({ limit: '5mb' }));

  // Apply rate limiting across all /api routes
  app.use('/api', apiRateLimiter);

  // Evaluation 1 & 2 Backend Routes
  app.use('/api', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);

  // ML Gateway, Predictions, Analytics & Teacher Alerts (Evaluations 3-5)
  app.use('/api/predictions', predictionRoutes);
  app.use('/api/alerts', alertRoutes);

  // Unknown API route handler + central JSON error handler
  app.use('/api', notFoundHandler);
  app.use('/api', errorHandler);

  if (!env.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`EduPulse server listening on http://0.0.0.0:${env.port}`);
    void connectDatabase();
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduPulse server:', err);
  process.exit(1);
});
