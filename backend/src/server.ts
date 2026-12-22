import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const env = loadEnv();
const { app, liveSync } = createApp(env);
liveSync.start();

const server = app.listen(env.PORT, () => {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      msg: "omnipulse-backend started",
      port: env.PORT,
      syncIntervalSec: env.LIVE_SYNC_INTERVAL_SEC,
    })
  );
});

const shutdown = (signal: string) => {
  console.log(JSON.stringify({ ts: new Date().toISOString(), msg: `shutting down (${signal})` }));
  liveSync.stop();
  server.close(() => process.exit(0));
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
