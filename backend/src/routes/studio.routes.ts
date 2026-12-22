import { Router } from "express";
import { z } from "zod";
import { NotFoundError, ValidationError } from "../errors/AppError.js";
import { isSafeHttpsUrl } from "../middleware/security.js";
import type { StudioRepository } from "../repositories/studio.repository.js";
import type { AnalyticsService } from "../services/analytics.service.js";
import type { LiveSyncService } from "../services/liveSync.service.js";
import type { ContentFormat, DateRangeKey, Platform, PlatformFilter } from "../types/studio.js";

const platformEnum = z.enum(["youtube", "instagram", "facebook"]);
const formatEnum = z.enum(["short", "video", "post"]);
const rangeEnum = z.enum(["7d", "28d", "90d", "365d"]);

const createAccountSchema = z.object({
  platform: platformEnum,
  handle: z.string().trim().min(2).max(60),
  displayName: z.string().trim().min(2).max(80),
  externalId: z.string().trim().min(2).max(120),
  followers: z.coerce.number().int().min(0).max(500_000_000).optional(),
});

const updateAccountSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  handle: z.string().trim().min(2).max(60).optional(),
  externalId: z.string().trim().min(2).max(120).optional(),
  status: z.enum(["live", "demo", "paused"]).optional(),
});

const createScheduleSchema = z.object({
  title: z.string().trim().min(2).max(140),
  caption: z.string().trim().max(2200).default(""),
  hashtags: z.string().trim().max(400).default(""),
  format: formatEnum,
  accountIds: z.array(z.string().min(1)).min(1).max(20),
  mediaUrl: z.string().trim().refine(isSafeHttpsUrl, "mediaUrl must be a public https:// URL"),
  thumbnailUrl: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isSafeHttpsUrl(v), "thumbnailUrl must be a public https:// URL"),
  scheduledAt: z.string().datetime(),
  timezone: z.string().trim().min(2).max(60).default("Asia/Kolkata"),
  status: z.enum(["draft", "scheduled"]).default("scheduled"),
});

const updateScheduleSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  caption: z.string().trim().max(2200).optional(),
  hashtags: z.string().trim().max(400).optional(),
  scheduledAt: z.string().datetime().optional(),
  status: z.enum(["draft", "scheduled", "published", "failed"]).optional(),
});

export function createStudioRouter(deps: {
  repo: StudioRepository;
  liveSync: LiveSyncService;
  analytics: AnalyticsService;
}) {
  const router = Router();

  router.get("/live/pulse", (req, res) => {
    const accountId = typeof req.query.accountId === "string" ? req.query.accountId : "all";
    res.setHeader("Cache-Control", "no-store");
    res.json(deps.liveSync.getPulseSnapshot(accountId));
  });

  router.post("/live/sync", async (_req, res, next) => {
    try {
      res.json(await deps.liveSync.syncNow());
    } catch (err) {
      next(err);
    }
  });

  router.get("/live/stream", (_req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    if (!deps.liveSync.subscribe(res)) {
      res.status(503).json({ error: "Too many live stream subscribers" });
    }
  });

  router.get("/accounts", (req, res) => {
    const platform = platformEnum.safeParse(req.query.platform);
    res.json({ accounts: deps.repo.listAccounts(platform.success ? platform.data : undefined) });
  });

  router.post("/accounts", (req, res, next) => {
    try {
      const body = createAccountSchema.parse(req.body);
      const account = deps.repo.createAccount(body);
      res.status(201).json({ account });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/accounts/:id", (req, res, next) => {
    try {
      const patch = updateAccountSchema.parse(req.body);
      const updated = deps.repo.updateAccount(req.params.id, patch);
      if (!updated) throw new NotFoundError("Account not found");
      res.json({ account: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/accounts/:id", (req, res, next) => {
    try {
      if (!deps.repo.deleteAccount(req.params.id)) throw new NotFoundError("Account not found");
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get("/schedules", (_req, res) => {
    res.json({ schedules: deps.repo.listSchedules() });
  });

  router.post("/schedules", (req, res, next) => {
    try {
      const body = createScheduleSchema.parse(req.body);
      const accounts = body.accountIds
        .map((id) => deps.repo.findAccount(id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a));
      if (accounts.length === 0) {
        throw new ValidationError("Select at least one valid connected account");
      }
      const platforms = [...new Set(accounts.map((a) => a.platform))] as Platform[];
      const schedule = deps.repo.createSchedule({
        ...body,
        accountIds: accounts.map((a) => a.id),
        platforms,
      });
      res.status(201).json({ schedule });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/schedules/:id", (req, res, next) => {
    try {
      const patch = updateScheduleSchema.parse(req.body);
      const updated = deps.repo.updateSchedule(req.params.id, patch);
      if (!updated) throw new NotFoundError("Scheduled item not found");
      res.json({ schedule: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post("/schedules/:id/publish", (req, res, next) => {
    try {
      const updated = deps.repo.updateSchedule(req.params.id, {
        status: "published",
        publishedAt: new Date().toISOString(),
      });
      if (!updated) throw new NotFoundError("Scheduled item not found");
      res.json({ schedule: updated });
    } catch (err) {
      next(err);
    }
  });

  router.delete("/schedules/:id", (req, res, next) => {
    try {
      if (!deps.repo.deleteSchedule(req.params.id)) throw new NotFoundError("Scheduled item not found");
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  const parseDeskQuery = (query: Record<string, unknown>) => {
    const range: DateRangeKey = rangeEnum.safeParse(query.range).success
      ? (query.range as DateRangeKey)
      : "28d";
    const platform: PlatformFilter =
      query.platform === "all" || platformEnum.safeParse(query.platform).success
        ? ((query.platform as PlatformFilter) || "all")
        : "all";
    const format: "all" | ContentFormat =
      query.format === "all" || formatEnum.safeParse(query.format).success
        ? ((query.format as "all" | ContentFormat) || "all")
        : "all";
    const accountId = typeof query.accountId === "string" && query.accountId ? query.accountId : "all";
    return { range, platform, accountId, format };
  };

  router.get("/analytics/desk", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(deps.analytics.getDesk(parseDeskQuery(req.query)));
  });

  router.get("/analytics/export.csv", (req, res) => {
    const csv = deps.analytics.exportDeskCsv(parseDeskQuery(req.query));
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="omnipulse-analytics.csv"');
    res.send(csv);
  });

  return router;
}
