import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  LIVE_SYNC_INTERVAL_SEC: z.coerce.number().int().min(60).max(120).default(90),
  STUDIO_API_KEY: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REDIRECT_URI: z.string().optional().default(""),
  SESSION_SECRET: z.string().optional().default(""),
  YOUTUBE_API_KEY: z.string().optional().default(""),
  META_ACCESS_TOKEN: z.string().optional().default(""),
  DATA_FILE: z.string().optional().default(""),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid environment config: ${parsed.error.message}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production" && env.CORS_ORIGIN.includes("*")) {
    throw new Error("CORS_ORIGIN cannot use wildcard '*' in production");
  }
  if (env.NODE_ENV === "production" && env.GOOGLE_CLIENT_ID && !env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is required in production when Google OAuth is enabled");
  }
  return env;
}
