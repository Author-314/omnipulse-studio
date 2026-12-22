"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  Lock,
  Radio,
  ShieldCheck,
  Terminal,
} from "lucide-react";

const REDIRECT_URI = "http://localhost:4000/api/auth/google/callback";
const JS_ORIGIN = "http://localhost:3000";

const ENV_TEMPLATE = `# Backend Server
PORT=4000
CORS_ORIGIN=http://localhost:3000
FRONTEND_URL=http://localhost:3000
LIVE_SYNC_INTERVAL_SEC=90

# Google Login (OAuth 2.0) — from Google Cloud Console
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:4000/api/auth/google/callback
SESSION_SECRET=replace-with-a-long-random-hex-string

# Platform APIs (Optional for live external polling)
YOUTUBE_API_KEY=your-youtube-data-api-v3-key
META_ACCESS_TOKEN=your-long-lived-instagram-and-facebook-token`;

function CopyBox({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-xl bg-[#121212] border border-white/10 p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
          {label}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1f1f1f] hover:bg-[#2a2a2a] text-[11px] font-medium text-neutral-200 transition"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="text-xs text-[#b8b6ff] font-mono overflow-x-auto whitespace-pre-wrap break-all">
        {value}
      </pre>
    </div>
  );
}

export default function HowToPage() {
  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-[#0f0f0f]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-5xl mx-auto h-full px-5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="h-8 w-8 rounded-lg bg-[#7e7bf6] flex items-center justify-center">
              <Radio className="w-4 h-4 text-white" />
            </span>
            <span className="text-[15px]">OmniPulse Studio</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-neutral-300 hover:text-white hover:bg-[#1f1f1f] transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Front Page
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white text-black hover:bg-neutral-200 transition"
            >
              Open Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-5 py-10 md:py-14 space-y-10">
        <section className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1b1b1b] border border-white/10 text-xs text-[#b8b6ff]">
            <KeyRound className="w-3.5 h-3.5" />
            API & OAuth Setup Guide
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight">
            How to find and add your APIs
          </h1>
          <p className="text-sm text-neutral-400 max-w-2xl leading-relaxed">
            Step-by-step guide to creating your Google OAuth credentials, YouTube Data API key, and
            Meta (Instagram & Facebook) tokens, then wiring them safely into{" "}
            <code className="px-1.5 py-0.5 rounded bg-[#1f1f1f] text-neutral-200">backend/.env</code>.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { href: "#google-oauth", label: "1. Google Login & YouTube" },
              { href: "#instagram-api", label: "2. Instagram Graph API" },
              { href: "#facebook-api", label: "3. Facebook Pages API" },
              { href: "#env-setup", label: "4. Add Keys to backend/.env" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#1b1b1b] border border-white/10 hover:bg-[#252525] transition"
              >
                {item.label}
              </a>
            ))}
          </div>
        </section>

        <section id="google-oauth" className="studio-card p-6 md:p-7 space-y-5 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold">1. Google Login (OAuth 2.0) & YouTube API</h2>
              <p className="text-xs text-neutral-400 mt-1">
                Portal:{" "}
                <span className="text-neutral-200 font-mono">console.cloud.google.com</span>
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#7e7bf6]/15 text-[#b8b6ff]">
              Required for Google Login
            </span>
          </div>

          <ol className="space-y-3 text-sm text-neutral-300 list-decimal list-inside leading-relaxed">
            <li>
              Open <strong className="text-white">Google Cloud Console</strong> and create a new
              project (for example, <code className="text-neutral-200">OmniPulse Studio</code>).
            </li>
            <li>
              Go to <strong className="text-white">APIs & Services → Library</strong>, search for
              and enable <strong className="text-white">YouTube Data API v3</strong> and{" "}
              <strong className="text-white">YouTube Analytics API</strong>.
            </li>
            <li>
              Go to <strong className="text-white">Google Auth Platform → Audience / OAuth consent screen</strong>,
              choose <strong className="text-white">External</strong>, fill in your app name & email,
              and add your Google account under <strong className="text-white">Test users</strong>.
            </li>
            <li>
              Go to <strong className="text-white">APIs & Services → Credentials → Create Credentials → OAuth client ID</strong>,
              select <strong className="text-white">Web application</strong>, and paste these exact URLs:
            </li>
          </ol>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <CopyBox label="Authorized JavaScript origin" value={JS_ORIGIN} />
            <CopyBox label="Authorized redirect URI" value={REDIRECT_URI} />
          </div>

          <ol start={5} className="space-y-2 text-sm text-neutral-300 list-decimal list-inside leading-relaxed">
            <li>
              Copy the generated <code className="text-neutral-200">Client ID</code> and{" "}
              <code className="text-neutral-200">Client Secret</code> for{" "}
              <code className="text-neutral-200">GOOGLE_CLIENT_ID</code> and{" "}
              <code className="text-neutral-200">GOOGLE_CLIENT_SECRET</code>.
            </li>
            <li>
              Optional for public channel stats: under <strong className="text-white">Credentials → Create Credentials → API key</strong>,
              copy your key into <code className="text-neutral-200">YOUTUBE_API_KEY</code>.
            </li>
          </ol>
        </section>

        <section id="instagram-api" className="studio-card p-6 md:p-7 space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold">2. Instagram Graph API</h2>
              <p className="text-xs text-neutral-400 mt-1">
                Portal:{" "}
                <span className="text-neutral-200 font-mono">developers.facebook.com</span>
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-orange-500/15 text-orange-300">
              Instagram Reels & Insights
            </span>
          </div>

          <ol className="space-y-3 text-sm text-neutral-300 list-decimal list-inside leading-relaxed">
            <li>
              Switch your Instagram account to a <strong className="text-white">Professional (Creator or Business)</strong>{" "}
              account in Instagram Settings and link it to a Facebook Page.
            </li>
            <li>
              In <strong className="text-white">Meta for Developers</strong>, click{" "}
              <strong className="text-white">My Apps → Create App</strong> and choose the{" "}
              <strong className="text-white">Business</strong> use case.
            </li>
            <li>
              Add the <strong className="text-white">Instagram Graph API</strong> product to your app.
            </li>
            <li>
              Open <strong className="text-white">Tools → Graph API Explorer</strong>, select your app,
              request permissions <code className="text-neutral-200">instagram_basic</code>,{" "}
              <code className="text-neutral-200">instagram_manage_insights</code>, and{" "}
              <code className="text-neutral-200">instagram_content_publish</code>, then exchange the
              short-lived token for a 60-day long-lived token and store it as{" "}
              <code className="text-neutral-200">META_ACCESS_TOKEN</code>.
            </li>
          </ol>
        </section>

        <section id="facebook-api" className="studio-card p-6 md:p-7 space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold">3. Facebook Pages & Insights API</h2>
              <p className="text-xs text-neutral-400 mt-1">
                Portal:{" "}
                <span className="text-neutral-200 font-mono">developers.facebook.com/tools/explorer</span>
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-sky-500/15 text-sky-300">
              Facebook Views & Scheduling
            </span>
          </div>

          <ol className="space-y-3 text-sm text-neutral-300 list-decimal list-inside leading-relaxed">
            <li>
              In the same Meta Business app, open <strong className="text-white">Graph API Explorer</strong>{" "}
              and add permissions: <code className="text-neutral-200">pages_show_list</code>,{" "}
              <code className="text-neutral-200">pages_read_engagement</code>,{" "}
              <code className="text-neutral-200">read_insights</code>, and{" "}
              <code className="text-neutral-200">pages_manage_posts</code>.
            </li>
            <li>
              Click <strong className="text-white">Generate Access Token</strong>, select the Facebook
              Page(s) you manage, and query <code className="text-neutral-200">GET /me/accounts</code>{" "}
              to retrieve your Page ID and Page Access Token.
            </li>
            <li>
              Use the Page Access Token in <code className="text-neutral-200">META_ACCESS_TOKEN</code>{" "}
              (or connect each account handle inside the <Link href="/accounts" className="text-[#b8b6ff] hover:underline">Accounts</Link> page).
            </li>
          </ol>
        </section>

        <section id="env-setup" className="studio-card p-6 md:p-7 space-y-5 scroll-mt-20">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-[#b8b6ff]" />
            <h2 className="text-xl font-semibold">4. Add Credentials to backend/.env & Restart</h2>
          </div>

          <p className="text-sm text-neutral-300 leading-relaxed">
            Create or edit <code className="px-1.5 py-0.5 rounded bg-[#121212] text-neutral-200">backend/.env</code>{" "}
            in your project folder and paste your credentials:
          </p>

          <CopyBox label="backend/.env" value={ENV_TEMPLATE} />

          <div className="rounded-xl bg-[#151515] border border-white/10 p-4 space-y-2 text-xs text-neutral-300">
            <div className="flex items-center gap-2 font-semibold text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Security checklist
            </div>
            <ul className="space-y-1.5 list-disc list-inside text-neutral-400">
              <li>
                Never commit <code className="text-neutral-200">.env</code> to GitHub (it is already
                ignored by <code className="text-neutral-200">.gitignore</code>).
              </li>
              <li>
                Sessions are stored in signed <code className="text-neutral-200">HttpOnly</code>{" "}
                cookies—API secrets stay on the backend and are never exposed to browser JavaScript.
              </li>
              <li>
                After saving <code className="text-neutral-200">backend/.env</code>, restart{" "}
                <code className="text-neutral-200">npm run dev</code> and return to the{" "}
                <Link href="/" className="text-[#b8b6ff] hover:underline">Front Page</Link>—the
                status badge will turn green (<strong className="text-emerald-400">Credentials detected</strong>).
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold bg-[#7e7bf6] hover:bg-[#6e6be8] text-white transition"
            >
              <Lock className="w-3.5 h-3.5" />
              Back to Google Sign-In
            </Link>
            <Link
              href="/accounts"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition"
            >
              Manage Connected Accounts
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
