import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError, UnauthorizedError } from "../errors/AppError.js";

const PRIVATE_HOST_RE =
  /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|::1|\[::1\]|\[?::ffff:|\[?fe80:|\[?f[cd][0-9a-f]{2}:|172\.(1[6-9]|2\d|3[0-1])\.)|\.(local|internal|localhost)$/i;

export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".") || PRIVATE_HOST_RE.test(host)) return false;
    if (/^\d+$/.test(host) || /^0x/i.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

export function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function timingSafeMatch(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function createApiKeyAuth(apiKey: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!apiKey) return next();
    const header = req.header("x-studio-key") || "";
    const bearer = req.header("authorization")?.replace(/^Bearer\s+/i, "") || "";
    const candidate = header || bearer;
    if (!candidate || !timingSafeMatch(candidate, apiKey)) {
      return next(new UnauthorizedError("Invalid or missing studio API key"));
    }
    return next();
  };
}

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const reqId = crypto.randomBytes(6).toString("hex");
  res.setHeader("x-request-id", reqId);
  res.on("finish", () => {
    if (process.env.NODE_ENV === "test") return;
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        reqId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Date.now() - start,
      })
    );
  });
  next();
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: "Validation failed",
      code: "VALIDATION_ERROR",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }
  if (process.env.NODE_ENV !== "test") {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: "error", err: String(err) }));
  }
  return res.status(500).json({ error: "Internal server error", code: "INTERNAL_ERROR" });
}
