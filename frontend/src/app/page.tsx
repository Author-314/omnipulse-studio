"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  AlertCircle,
  Radio,
  ShieldCheck,
  Activity,
} from "lucide-react";
import { API_BASE, apiFetch, type AuthSessionResponse } from "@/lib/api";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  missing_google_config:
    "Google OAuth credentials are not configured in backend/.env yet. Follow the API Guide to add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
  invalid_state: "Google sign-in state expired or mismatched. Please try signing in again.",
  token_exchange_failed: "Google rejected the OAuth token exchange. Double-check your Client Secret and Redirect URI.",
  profile_fetch_failed: "Signed in, but could not load your Google profile. Please try again.",
  oauth_error: "Unexpected error during Google sign-in. Check backend logs and try again.",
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
  const router = useRouter();
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [authError, setAuthError] = useState<string>("");
  const [demoLoading, setDemoLoading] = useState(false);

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

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      await apiFetch("/api/auth/demo", { method: "POST" });
      router.push("/dashboard");
    } catch {
      router.push("/dashboard");
    } finally {
      setDemoLoading(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setSession((prev) => (prev ? { ...prev, authenticated: false, user: null } : null));
  };

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-[#0f0f0f]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="h-8 w-8 rounded-lg bg-[#7e7bf6] flex items-center justify-center shadow-sm shadow-[#7e7bf6]/30">
              <Radio className="w-4 h-4 text-white" />
            </span>
            <span className="text-[15px]">OmniPulse Studio</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/how-to"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-neutral-300 hover:text-white hover:bg-[#1f1f1f] transition"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#b8b6ff]" />
              How to Add APIs
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white text-black hover:bg-neutral-200 transition"
            >
              Open Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-5 py-12 md:py-20 space-y-16">
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1b1b1b] border border-white/10 text-xs text-neutral-300">
              <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" />
              YouTube · Instagram · Facebook in one studio
            </div>

            <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-[1.1]">
              One command center for your{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#7e7bf6] to-[#38bdf8]">
                live views, insights & scheduling
              </span>
            </h1>

            <p className="text-base text-neutral-400 max-w-xl leading-relaxed">
              Monitor real-time views updating every 90 seconds, inspect deep Channel Insights across
              Shorts and videos, and schedule multi-platform uploads from one clean dark workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/how-to"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium bg-[#1b1b1b] border border-white/15 hover:bg-[#252525] transition"
              >
                <BookOpen className="w-4 h-4 text-[#b8b6ff]" />
                Read API & Google Setup Tutorial
              </Link>
              <Link
                href="/analytics/hub_overview"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium text-neutral-300 hover:text-white transition"
              >
                Preview Channel Insights
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="studio-card-elevated p-6 md:p-7 space-y-5 shadow-2xl shadow-black/40">
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight">Sign in to OmniPulse</h2>
                <p className="text-xs text-neutral-400">
                  Connect your Google account for OAuth sign-in and YouTube channel access.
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
                  <div className="rounded-xl bg-[#151515] border border-white/10 p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{session.user.name}</div>
                      <div className="text-xs text-neutral-400 truncate">{session.user.email}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 shrink-0">
                      {session.user.provider === "google" ? "Google OAuth" : "Local Demo"}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Link
                      href="/dashboard"
                      className="w-full py-2.5 px-4 rounded-xl bg-[#7e7bf6] hover:bg-[#6e6be8] text-white text-sm font-semibold text-center inline-flex items-center justify-center gap-2 transition"
                    >
                      Open Studio Dashboard
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full py-2 px-4 rounded-xl bg-[#151515] border border-white/10 hover:bg-[#252525] text-xs font-medium text-neutral-300 transition"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <a
                    href={`${API_BASE}/api/auth/google`}
                    className="w-full py-3 px-4 rounded-xl bg-white text-black hover:bg-neutral-100 text-sm font-semibold inline-flex items-center justify-center gap-3 transition"
                  >
                    <GoogleMark />
                    Continue with Google
                  </a>

                  <div className="flex items-center gap-3 text-[11px] text-neutral-500 py-1">
                    <div className="flex-1 h-px bg-white/10" />
                    <span>or explore locally</span>
                    <div className="flex-1 h-px bg-white/10" />
                  </div>

                  <button
                    type="button"
                    onClick={handleDemoLogin}
                    disabled={demoLoading}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#252525] hover:bg-[#2f2f2f] border border-white/10 text-xs font-medium text-white transition disabled:opacity-60"
                  >
                    {demoLoading ? "Opening studio..." : "Continue in Local Demo Mode"}
                  </button>
                </div>
              )}

              <div className="pt-4 border-t border-white/10 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-neutral-400">Google OAuth status</span>
                  {session?.googleConfigured ? (
                    <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Credentials detected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Not configured yet
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-400 leading-relaxed">
                  Need your Google Client ID, YouTube API key, or Meta tokens?{" "}
                  <Link href="/how-to" className="text-[#b8b6ff] hover:underline">
                    See the step-by-step How-To guide
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="studio-card p-5 space-y-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#7e7bf6]/15 text-[#b8b6ff] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <h3 className="font-semibold text-sm">Live 90-Second Pulse</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Track real-time views across YouTube, Instagram, and Facebook with live traffic source
              attribution streamed over SSE.
            </p>
          </div>

          <div className="studio-card p-5 space-y-2.5">
            <div className="h-9 w-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <h3 className="font-semibold text-sm">Channel Insights & Advanced Mode</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Inspect Overview, Content, and Audience metrics with interactive time-series charts,
              active-hours heatmaps, and CSV exports.
            </p>
          </div>

          <div className="studio-card p-5 space-y-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
            <h3 className="font-semibold text-sm">Unified Multi-Account Scheduler</h3>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Queue Shorts, Reels, videos, and posts across connected accounts from a single
              validated scheduling pipeline.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
