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
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

  const allowedOrigins = Array.from(
    new Set(
      [...env.CORS_ORIGIN.split(","), env.FRONTEND_URL]
        .map((o) => o.trim().replace(/\/$/, ""))
        .filter(Boolean)
    )
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) return cb(null, true);
        const err = new Error("Origin not allowed by CORS") as Error & { status?: number; code?: string };
        err.status = 403;
        err.code = "CORS_FORBIDDEN";
        return cb(err);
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
      ui: env.FRONTEND_URL,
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
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });
  app.use(errorHandler);

  return { app, liveSync, repo };
}
