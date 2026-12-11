import "dotenv/config";
import cors from "cors";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDatabase } from "./server/config/db.js";
import { getEnv } from "./server/config/env.js";
import { errorHandler, notFoundHandler } from "./server/middleware/errorHandler.js";
import { apiRateLimiter } from "./server/middleware/rateLimiter.js";
import { alertRoutes } from "./server/routes/alertRoutes.js";
import { authRoutes } from "./server/routes/authRoutes.js";
import { dashboardRoutes } from "./server/routes/dashboardRoutes.js";
import { healthRoutes } from "./server/routes/healthRoutes.js";
import { interventionRoutes } from "./server/routes/interventionRoutes.js";
import { predictionRoutes } from "./server/routes/predictionRoutes.js";
import { settingsRoutes } from "./server/routes/settingsRoutes.js";
import { studentRoutes } from "./server/routes/studentRoutes.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
async function startServer() {
  const env = getEnv();
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    cors({
      origin: env.corsOrigin
    })
  );
  app.use(express.json({ limit: "5mb" }));
  app.use("/api", apiRateLimiter);
  app.use("/api", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/students", studentRoutes);
  app.use("/api/predictions", predictionRoutes);
  app.use("/api/alerts", alertRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/interventions", interventionRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api", notFoundHandler);
  app.use("/api", errorHandler);
  if (!env.isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(env.port, "0.0.0.0", () => {
    console.log(`EduPulse server listening on http://0.0.0.0:${env.port}`);
    void connectDatabase();
  });
}
startServer().catch((err) => {
  console.error("Failed to start EduPulse server:", err);
  process.exit(1);
});
