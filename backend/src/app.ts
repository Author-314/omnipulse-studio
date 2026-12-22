import compression from "compression";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import type { AppEnv } from "./config/env.js";
import { createApiKeyAuth, errorHandler, requestLogger } from "./middleware/security.js";
import { StudioRepository } from "./repositories/studio.repository.js";
import { createAuthRouter } from "./routes/auth.routes.js";
import { createStudioRouter } from "./routes/studio.routes.js";
import { AnalyticsService } from "./services/analytics.service.js";
import { LiveSyncService } from "./services/liveSync.service.js";

export function createApp(env: AppEnv) {
  const repo = new StudioRepository(env.DATA_FILE || undefined);
  const liveSync = new LiveSyncService(repo, env);
  const analytics = new AnalyticsService(repo, liveSync);

  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

  const allowedOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
    })
  );

  app.use(compression({ filter: (req, res) => req.path !== "/api/live/stream" && compression.filter(req, res) }));
  app.use(express.json({ limit: "256kb" }));
  app.use(requestLogger);

  app.get("/", (_req, res) => {
    res.json({
      service: "omnipulse-backend",
      status: "ok",
      ui: "http://localhost:3000",
      health: "/api/health",
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "omnipulse-backend",
      syncIntervalSec: env.LIVE_SYNC_INTERVAL_SEC,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  const apiLimiter = rateLimit({
    windowMs: 60_000,
    limit: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use("/api/auth", apiLimiter, createAuthRouter(env));
  app.use("/api", apiLimiter, createApiKeyAuth(env.STUDIO_API_KEY), createStudioRouter({ repo, liveSync, analytics }));
  app.use(errorHandler);

  return { app, liveSync, repo };
}
