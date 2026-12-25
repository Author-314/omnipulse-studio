import readline from "node:readline";

const byOperation = new Map();
for await (const line of readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})) {
  let value;
  try {
    value = JSON.parse(line);
    if (typeof value.message === "string") value = JSON.parse(value.message);
  } catch {
    continue;
  }
  if (value.event !== "api.request" || !Number.isFinite(value.elapsed_ms))
    continue;
  const key = value.method + " " + value.operation;
  const durations = byOperation.get(key) || [];
  durations.push(value.elapsed_ms);
  byOperation.set(key, durations);
}
const result = [...byOperation]
  .map(([operation, durations]) => {
    durations.sort((a, b) => a - b);
    return {
      operation,
      count: durations.length,
      p95_ms: durations[Math.ceil(durations.length * 0.95) - 1],
    };
  })
  .sort((a, b) => b.p95_ms - a.p95_ms);
for (const item of result) console.log(JSON.stringify(item));
if (!result.length) {
  console.error("No OmniPulse request events found.");
  process.exitCode = 1;
}
