import type { NextRequest } from "next/server";
import type { SessionUser } from "./types";
import { fingerprint, incrementWindow } from "./redis";
import { sbFetch } from "./supabase";

export function canManageSupport(user: SessionUser) {
  const admins = (process.env.STUDIO_SUPPORT_IDS || "")
    .split(",")
    .map((id) => id.trim());
  return admins.includes(user.id) && Boolean(user.id);
}

export async function takeRate(
  req: NextRequest,
  user: SessionUser | null,
  route: string,
) {
  if (route === "/health" || route.startsWith("/cron/")) return true;
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const principal = user ? "uid:" + user.id : "ip:" + ip;
  const read = req.method === "GET";
  const category =
    route.startsWith("/auth/") && route !== "/auth/me"
      ? "oauth"
      : read
        ? "read"
        : "write";
  const bucket = fingerprint(principal) + ":" + category;
  const limit = category === "oauth" ? 30 : read ? 120 : 35;
  let hits = await incrementWindow(
    "studio:rate:" + bucket + ":" + Math.floor(Date.now() / 60000),
    90,
  );
  if (hits === undefined) {
    const fallback = await sbFetch("rpc/studio_take_rate", {
      method: "POST",
      body: JSON.stringify({ p_bucket: bucket }),
    });
    if (fallback?.ok) hits = Number(await fallback.json());
  }
  // Do not make reads depend on the availability of the rate-limit store.
  return hits === undefined
    ? read || process.env.VERCEL_ENV !== "production"
      ? true
      : null
    : hits <= limit;
}
