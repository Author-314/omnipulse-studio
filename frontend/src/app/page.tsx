"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { API_BASE, apiFetch, type AuthSessionResponse } from "@/lib/api";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  missing_google_config:
    "Google OAuth credentials are not set in your deployment environment yet. Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and SESSION_SECRET in Vercel Project Settings → Environment Variables.",
  invalid_state: "Google sign-in state expired or mismatched. Please try signing in again.",
  token_exchange_failed:
    "Google rejected the OAuth token exchange. Double-check your Client Secret and Authorized Redirect URI in Google Cloud Console.",
  profile_fetch_failed: "Signed in, but could not load your Google profile. Please try again.",
  oauth_error: "Unexpected error during Google sign-in. Check your OAuth configuration and try again.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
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
    <div className="min-h-screen hero-aurora-mesh text-white flex flex-col">
      <div className="h-[2px] w-full bg-gradient-to-r from-[#7c6df6] via-[#38bdf8] to-[#fb7185]" />

      <header className="sticky top-0 z-30 h-16 bg-[#06070a]/75 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-[#7c6df6] via-[#6366f1] to-[#38bdf8] flex items-center justify-center shadow-lg shadow-[#7c6df6]/30">
              <Radio className="w-4 h-4 text-white" />
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight">
              OmniPulse Studio
            </span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/how-to"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.06] transition"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#c4b5fd]" />
              API Setup Guide
            </Link>
            <Link
              href="/dashboard"
              className="btn-aurora inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold"
            >
              Open Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-5 py-14 md:py-20 space-y-20">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-7">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.1] text-xs text-slate-200 backdrop-blur">
              <Sparkles className="w-3.5 h-3.5 text-[#38bdf8]" />
              Creator OS · YouTube · Instagram · Facebook
            </div>

            <h1 className="font-display text-4xl sm:text-5xl md:text-[56px] font-extrabold tracking-tight leading-[1.05]">
              Every creator metric.{" "}
              <span className="text-gradient-aurora">One live pulse.</span>
            </h1>

            <p className="text-base md:text-[17px] text-slate-300/90 max-w-xl leading-relaxed">
              Track 90-second real-time view velocity, inspect deep Channel Insights across Shorts
              and long-form uploads, and queue multi-platform drops from one obsidian command
              center.
            </p>

            <div className="grid grid-cols-3 gap-3 max-w-md pt-1">
              <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] px-4 py-3">
                <div className="font-mono-num text-xl font-bold text-white">90s</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Live sync cadence</div>
              </div>
              <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] px-4 py-3">
                <div className="font-mono-num text-xl font-bold text-[#38bdf8]">3</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Unified networks</div>
              </div>
              <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] px-4 py-3">
                <div className="font-mono-num text-xl font-bold text-[#c4b5fd]">1-Click</div>
                <div className="text-[11px] text-slate-400 mt-0.5">YouTube OAuth</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/how-to"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-white/[0.05] border border-white/[0.12] hover:bg-white/[0.09] transition"
              >
                <BookOpen className="w-4 h-4 text-[#c4b5fd]" />
                Connect Google & Meta APIs
              </Link>
              <Link
                href="/analytics/hub_overview"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium text-slate-300 hover:text-white transition"
              >
                Explore Channel Insights
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="p-[1px] rounded-[20px] bg-gradient-to-br from-[#7c6df6]/60 via-[#38bdf8]/40 to-[#fb7185]/45 shadow-2xl shadow-[#7c6df6]/15">
              <div className="rounded-[19px] bg-[#0b0e16]/95 backdrop-blur-xl p-6 md:p-7 space-y-5">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-[#c4b5fd]">
                    Creator Access
                  </div>
                  <h2 className="font-display text-2xl font-bold tracking-tight">
                    Sign in with Google
                  </h2>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Authenticate securely with Google OAuth to sync your YouTube channel and manage
                    multi-platform publishing.
                  </p>
                </div>

                {authError && (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                      <span>{authError}</span>
                    </div>
                    <Link
                      href="/how-to#google-oauth"
                      className="inline-flex items-center gap-1 text-white font-medium underline underline-offset-2"
                    >
                      Open Google OAuth setup guide →
                    </Link>
                  </div>
                )}

                {session?.authenticated && session.user ? (
                  <div className="space-y-4">
                    <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{session.user.name}</div>
                        <div className="text-xs text-slate-400 truncate">{session.user.email}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 shrink-0">
                        Google OAuth
                      </span>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <Link
                        href="/dashboard"
                        className="btn-aurora w-full py-3 px-4 rounded-xl text-sm font-semibold text-center inline-flex items-center justify-center gap-2"
                      >
                        Launch Studio Dashboard
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full py-2.5 px-4 rounded-xl bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] text-xs font-medium text-slate-300 transition"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <a
                      href={`${API_BASE}/api/auth/google`}
                      className="w-full py-3.5 px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-3 shadow-lg shadow-black/30 transition"
                    >
                      <GoogleMark />
                      Continue with Google
                    </a>

                    {session && !session.googleConfigured && (
                      <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3 text-[11px] text-slate-300 space-y-1.5">
                        <div className="font-medium text-amber-300">
                          Production OAuth env vars required
                        </div>
                        <div className="text-slate-400">
                          Add <code className="text-white">GOOGLE_CLIENT_ID</code>,{" "}
                          <code className="text-white">GOOGLE_CLIENT_SECRET</code>, and{" "}
                          <code className="text-white">SESSION_SECRET</code> in Vercel, and whitelist
                          this redirect URI:
                        </div>
                        <code className="block break-all rounded-lg bg-black/50 px-2.5 py-1.5 text-[10px] text-[#38bdf8] border border-white/[0.06]">
                          {session.redirectUri}
                        </code>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-white/10 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Google OAuth status</span>
                    {session?.googleConfigured ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready for production
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Awaiting env keys
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Need your Google Client ID, YouTube API key, or Meta tokens?{" "}
                    <Link href="/how-to" className="text-[#c4b5fd] hover:underline">
                      Follow the step-by-step API Setup Guide
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="studio-card-interactive p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#7c6df6]/25 to-[#38bdf8]/20 border border-[#7c6df6]/30 text-[#c4b5fd] flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
            <h3 className="font-display font-semibold text-base">Live 90-Second Pulse</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Monitor real-time views across YouTube, Instagram, and Facebook with live traffic
              source attribution and instant manual sync.
            </p>
          </div>

          <div className="studio-card-interactive p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#38bdf8]/25 to-[#6366f1]/20 border border-[#38bdf8]/30 text-[#38bdf8] flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="font-display font-semibold text-base">Channel Insights & Advanced Mode</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Inspect Overview, Content, and Audience metrics with interactive time-series charts,
              active-hours heatmaps, and CSV exports.
            </p>
          </div>

          <div className="studio-card-interactive p-6 space-y-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#fb7185]/25 to-[#f97316]/20 border border-[#fb7185]/30 text-[#fb7185] flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <h3 className="font-display font-semibold text-base">Unified Multi-Account Scheduler</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Queue Shorts, Reels, videos, and posts across connected accounts from a single
              validated scheduling pipeline.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
