import { registerOTel } from "@vercel/otel";

export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  registerOTel({
    serviceName: process.env.VERCEL_PROJECT_NAME || "omnipulse-studio",
    // Some provider URLs contain access tokens. Trace our named operations instead.
    instrumentations: [],
  });
}
