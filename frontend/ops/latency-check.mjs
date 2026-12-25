import { setTimeout as sleep } from "node:timers/promises";

const origin = new URL(process.env.PRODUCTION_ORIGIN);
if (origin.protocol !== "https:") throw new Error("Production origin must use HTTPS.");
const budget = Number(process.env.LATENCY_BUDGET_MS || 2000);
if (!Number.isFinite(budget) || budget <= 0) throw new Error("Invalid latency budget.");
const samples = [];
let failures = 0;
for (let index = 0; index < 20; index++) {
  const start = performance.now();
  try {
    const response = await fetch(new URL("/api/health", origin), {
      cache:"no-store",signal:AbortSignal.timeout(6000),redirect:"error",
    });
    if (!response.ok || (await response.json()).status !== "ok") failures++;
  } catch {
    failures++;
  }
  samples.push(Math.round(performance.now() - start));
  if (index < 19) await sleep(250);
}
samples.sort((a,b) => a-b);
const p95_ms = samples[Math.ceil(samples.length*.95)-1];
console.log(JSON.stringify({route:"/api/health",samples:samples.length,failures,p95_ms,budget_ms:budget}));
if (failures || p95_ms > budget) process.exitCode = 1;
