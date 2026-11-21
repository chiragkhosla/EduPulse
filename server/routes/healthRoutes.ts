import { Router, type Request, type Response } from 'express';
import { getDatabaseStatus } from '../config/db.ts';
import { getEnv } from '../config/env.ts';

export const healthRoutes = Router();

healthRoutes.get('/health', (_req: Request, res: Response) => {
  const db = getDatabaseStatus();
  const { nodeEnv } = getEnv();
  res.json({
    service: 'edupulse-express-backend',
    evaluationStage: 'Evaluation 5 - Final Integration',
    status: 'ok',
    environment: nodeEnv,
    database: db,
    timestamp: new Date().toISOString(),
  });
});
