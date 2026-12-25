import { createHash } from "node:crypto";

export function fingerprint(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function redis<T>(
  ...command: (string | number)[]
): Promise<T | undefined> {
  const explicit = Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
  );
  const url = explicit
    ? process.env.UPSTASH_REDIS_REST_URL
    : process.env.KV_REST_API_URL;
  const token = explicit
    ? process.env.UPSTASH_REDIS_REST_TOKEN
    : process.env.KV_REST_API_TOKEN;
  if (!url?.startsWith("https://") || !token) return undefined;
  try {
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(900),
      cache: "no-store",
    });
    if (response.ok) {
      const body = await response.json();
      if (!body.error) return body.result as T;
    }
  } catch {
    // Callers decide whether the operation can continue without Redis.
  }
  return undefined;
}

const increment =
  "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n";

export function incrementWindow(key: string, seconds: number) {
  return redis<number>("EVAL", increment, 1, key, seconds);
}

export async function memoize<T>(
  key: string,
  seconds: number,
  load: () => Promise<T>,
  canCache: (value: T) => boolean,
) {
  const cached = await redis<string | null>("GET", key);
  if (cached != null) {
    try {
      return JSON.parse(cached) as T;
    } catch {
      // Recompute invalid cached data.
    }
  }
  const result = await load();
  if (canCache(result))
    await redis("SET", key, JSON.stringify(result), "EX", seconds);
  return result;
}

export class CircuitOpen extends Error {}

export async function withCircuit<T>(
  scope: string,
  operation: () => Promise<T>,
  isTransient: (error: unknown) => boolean,
) {
  const key = "studio:circuit:" + scope;
  if ((await redis<number>("EXISTS", key + ":open")) === 1)
    throw new CircuitOpen();
  try {
    return await operation();
  } catch (error) {
    if (isTransient(error)) {
      const count = await incrementWindow(key + ":errors", 60);
      if (count === 5) await redis("SET", key + ":open", "1", "EX", 30);
    }
    throw error;
  }
}
