"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Copy, Radio } from "lucide-react";

function CopyBox({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(value).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-lg bg-[#09090b] border border-[#27272a] p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#a1a1aa]">{label}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px]"
        >
          {copied ? <Check className="w-3 h-3 text-[#22c55e]" /> : <Copy className="w-3 h-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="text-xs text-[#fafafa] font-mono overflow-x-auto whitespace-pre-wrap break-all">
        {value}
      </pre>
    </div>
  );
}

export default function HowToPage() {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const googleRedirectUri = `${origin}/api/auth/google/callback`;
  const metaRedirectUri = `${origin}/api/auth/meta/callback`;

  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col">
      <header className="sticky top-0 z-30 h-14 bg-[#09090b]/95 backdrop-blur-md border-b border-[#27272a]">
        <div className="max-w-4xl mx-auto h-full px-5 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="h-6 w-6 rounded-md bg-[#fafafa] flex items-center justify-center">
              <Radio className="w-3.5 h-3.5 text-[#09090b]" />
            </span>
            <span className="text-sm font-semibold">OmniPulse</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </Link>
            <Link
              href="/dashboard"
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
            >
              Open studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-5 py-10 md:py-14 space-y-8">
        <section className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight text-[#fafafa]">
            API &amp; OAuth setup guide
          </h1>
          <p className="text-sm text-[#a1a1aa] max-w-2xl leading-relaxed">
            Configure Google OAuth (YouTube Data + Analytics) and Meta Unified Login (Instagram +
            Facebook) so OmniPulse syncs real channel metrics.
          </p>
        </section>

        <section id="google-oauth" className="studio-card p-6 space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#fafafa]">1. Google OAuth &amp; YouTube API</h2>
              <p className="text-xs text-[#71717a] mt-0.5 font-mono">console.cloud.google.com</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#18181b] border border-[#27272a] text-[#d4d4d8]">
              YouTube Data + Analytics
            </span>
          </div>
          <ol className="space-y-2.5 text-sm text-[#d4d4d8] list-decimal list-inside leading-relaxed">
            <li>Enable <strong className="text-[#fafafa]">YouTube Data API v3</strong> and <strong className="text-[#fafafa]">YouTube Analytics API</strong> in your Google Cloud project.</li>
            <li>Create an <strong className="text-[#fafafa]">OAuth 2.0 Web Application</strong> client and add this redirect URI:</li>
          </ol>
          <CopyBox label="Authorized redirect URI" value={googleRedirectUri} />
          <p className="text-xs text-[#a1a1aa]">
            Save <code className="text-[#fafafa]">GOOGLE_CLIENT_ID</code> and <code className="text-[#fafafa]">GOOGLE_CLIENT_SECRET</code> in Vercel Environment Variables.
          </p>
        </section>

        <section id="instagram-api" className="studio-card p-6 space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#fafafa]">2. Meta Login (Instagram &amp; Facebook)</h2>
              <p className="text-xs text-[#71717a] mt-0.5 font-mono">developers.facebook.com</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/15 text-amber-300">
              Graph API v22.0
            </span>
          </div>
          <ol className="space-y-2.5 text-sm text-[#d4d4d8] list-decimal list-inside leading-relaxed">
            <li>Switch your Instagram account to <strong className="text-[#fafafa]">Professional (Creator or Business)</strong>.</li>
            <li>In <strong className="text-[#fafafa]">Facebook Login for Business → Settings</strong>, save this Valid OAuth Redirect URI:</li>
          </ol>
          <CopyBox label="Valid OAuth Redirect URI" value={metaRedirectUri} />
          <ol start={3} className="space-y-2.5 text-sm text-[#d4d4d8] list-decimal list-inside leading-relaxed">
            <li>In <strong className="text-[#fafafa]">App Roles → Roles</strong>, invite your Instagram account as an Instagram Tester and accept the invite inside the Instagram app under <strong className="text-[#fafafa]">Settings → Website permissions → Tester Invites</strong>.</li>
            <li>Verify <code className="text-[#fafafa]">instagram_basic</code> and <code className="text-[#fafafa]">instagram_manage_insights</code> are enabled in your Meta Unified Login configuration, then reconnect Instagram on <Link href="/accounts" className="text-[#fafafa] underline underline-offset-4">/accounts</Link>.</li>
          </ol>
        </section>
      </main>
    </div>
  );
}
