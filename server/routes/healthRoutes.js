import { Router } from "express";
import { getDatabaseStatus } from "../config/db.js";
import { getEnv } from "../config/env.js";
const healthRoutes = Router();
healthRoutes.get("/health", (_req, res) => {
  const db = getDatabaseStatus();
  const { nodeEnv } = getEnv();
  res.json({
    service: "edupulse-express-backend",
    evaluationStage: "Evaluation 5 - Final Integration",
    status: "ok",
    environment: nodeEnv,
    database: db,
    timestamp: (new Date()).toISOString()
  });
});
export {
  healthRoutes
};
