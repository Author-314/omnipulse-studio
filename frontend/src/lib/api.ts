export type Platform = "youtube" | "instagram" | "facebook";
export type ContentFormat = "short" | "video" | "post";
export type DateRangeKey = "7d" | "28d" | "90d" | "365d";

// Defaults to same-origin Next.js API routes (/api/*) on Vercel.
// Set NEXT_PUBLIC_API_URL to point at a standalone Express backend if desired.
export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";

export const PLATFORM_META: Record<Platform, { label: string; color: string; bg: string }> = {
  youtube: { label: "YouTube", color: "#ff3b5c", bg: "rgba(255, 59, 92, 0.14)" },
  instagram: { label: "Instagram", color: "#f97316", bg: "rgba(249, 115, 22, 0.14)" },
  facebook: { label: "Facebook", color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)" },
};

export function fmtCompact(n?: number | null): string {
  const val = Number(n ?? 0);
  if (!Number.isFinite(val)) return "0";
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString("en-US");
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  picture?: string;
  provider: "google";
}

export interface AuthSessionResponse {
  authenticated: boolean;
  user: AuthUser | null;
  googleConfigured: boolean;
  redirectUri: string;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000),
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
