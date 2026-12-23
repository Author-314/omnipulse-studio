"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { API_BASE, apiFetch, type AuthSessionResponse } from "@/lib/api";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  missing_google_config:
    "Google OAuth credentials are not set yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Vercel.",
  invalid_state: "Google sign-in state expired or mismatched. Try signing in again.",
  token_exchange_failed: "Google rejected the OAuth token exchange. Check your Client Secret and Redirect URI.",
  profile_fetch_failed: "Signed in, but could not load your Google profile. Try again.",
  oauth_error: "Unexpected error during Google sign-in. Check your OAuth config and try again.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.86z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.87-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.63H1.29a12 12 0 0 0 0 10.74l3.99-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export default function FrontPage() {
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [authError, setAuthError] = useState<string>("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errKey = params.get("auth") || "";
    if (errKey && AUTH_ERROR_MESSAGES[errKey]) {
      setAuthError(AUTH_ERROR_MESSAGES[errKey]);
    }

    let active = true;
    apiFetch<AuthSessionResponse>("/api/auth/me")
      .then((res) => {
        if (active) setSession(res);
      })
      .catch(() => {
        if (active) setSession(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setSession((prev) => (prev ? { ...prev, authenticated: false, user: null } : null));
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col">
      <header className="sticky top-0 z-30 h-14 bg-[#09090b]/95 backdrop-blur-md border-b border-[#27272a]">
        <div className="max-w-6xl mx-auto h-full px-5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="h-6 w-6 rounded-md bg-[#fafafa] flex items-center justify-center">
              <Radio className="w-3.5 h-3.5 text-[#09090b]" />
            </span>
            <span className="text-sm font-semibold text-[#fafafa]">OmniPulse</span>
          </Link>

          <nav className="flex items-center gap-2">
            <Link
              href="/how-to"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b] transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              API setup
            </Link>
            <Link
              href="/analytics/hub_overview"
              className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-md text-xs font-medium text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b] transition-colors"
            >
              Insights
            </Link>
            <Link
              href="/dashboard"
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
            >
              Open studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-5 py-14 md:py-24 space-y-20">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-semibold tracking-tight leading-[1.06] text-[#fafafa]">
              Every Short and Reel. Side by side, live.
            </h1>

            <p className="text-base text-[#a1a1aa] max-w-xl leading-relaxed">
              Track 60-second view velocity across YouTube, Instagram, and Facebook from one
              monochrome workspace — without tab-switching or waiting on 48-hour YouTube Analytics lag.
            </p>

            <div className="grid grid-cols-3 gap-3 max-w-md pt-2">
              <div className="rounded-lg bg-[#111113] border border-[#27272a] px-3.5 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#fafafa]">60s</div>
                <div className="text-xs text-[#71717a] mt-0.5">Snapshot cadence</div>
              </div>
              <div className="rounded-lg bg-[#111113] border border-[#27272a] px-3.5 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#fafafa]">3</div>
                <div className="text-xs text-[#71717a] mt-0.5">Official OAuth APIs</div>
              </div>
              <div className="rounded-lg bg-[#111113] border border-[#27272a] px-3.5 py-3">
                <div className="font-mono-num text-lg font-semibold text-[#22c55e]">100%</div>
                <div className="text-xs text-[#71717a] mt-0.5">Real channel data</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/how-to"
                className="btn-secondary inline-flex items-center gap-2 px-4 py-2 text-xs"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#a1a1aa]" />
                Connect Google &amp; Meta APIs
              </Link>
              <Link
                href="/analytics/hub_overview"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-[#a1a1aa] hover:text-[#fafafa] transition-colors"
              >
                Open Channel Insights
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl bg-[#111113] border border-[#27272a] p-6 space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-lg font-semibold text-[#fafafa]">Sign in to OmniPulse</h2>
                <p className="text-xs text-[#a1a1aa] leading-relaxed">
                  Sign in with Google to sync your YouTube channel, then connect Instagram and
                  Facebook on the Accounts page.
                </p>
              </div>

              {authError && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                    <span>{authError}</span>
                  </div>
                  <Link
                    href="/how-to#google-oauth"
                    className="inline-flex items-center gap-1 text-[#fafafa] font-medium underline underline-offset-2"
                  >
                    Open Google OAuth setup guide
                  </Link>
                </div>
              )}

              {session?.authenticated && session.user ? (
                <div className="space-y-3">
                  <div className="rounded-lg bg-[#18181b] border border-[#27272a] p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#fafafa] truncate">{session.user.name}</div>
                      <div className="text-xs text-[#a1a1aa] truncate">{session.user.email}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#22c55e]/15 text-[#22c55e] shrink-0">
                      Connected
                    </span>
                  </div>

                  <Link
                    href="/dashboard"
                    className="btn-primary w-full py-2.5 px-4 text-xs text-center inline-flex items-center justify-center gap-2"
                  >
                    Open dashboard
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-secondary w-full py-2 px-4 text-xs text-[#a1a1aa] hover:text-[#fafafa]"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <a
                    href={`${API_BASE}/api/auth/google`}
                    className="btn-primary w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2"
                  >
                    <GoogleMark />
                    Continue with Google
                  </a>
                  <Link
                    href="/accounts"
                    className="btn-secondary w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2"
                  >
                    Manage connected accounts
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              <div className="pt-3 border-t border-[#27272a] space-y-2 text-xs text-[#71717a]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#22c55e] shrink-0" />
                  <span>Signed HttpOnly session cookies — no client-side token storage</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#a1a1aa] shrink-0" />
                  <span>Official YouTube Data/Analytics v2 and Meta Graph v22.0 APIs</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-[#27272a] pt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <h3 className="text-sm font-medium text-[#fafafa]">60-second live velocity</h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Supabase snapshots capture real view deltas every minute so you see spikes as they happen.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-medium text-[#fafafa]">Channel &amp; video drill-down</h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Switch between YouTube, Instagram, and Facebook accounts and inspect every video&apos;s own trend.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-medium text-[#fafafa]">Zero bloat</h3>
            <p className="text-xs text-[#a1a1aa] leading-relaxed">
              Built for creators shipping short-form clips across platforms who want one fast check-in screen.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
