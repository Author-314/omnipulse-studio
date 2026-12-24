import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import type { Server } from "node:http";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { sanitizeCsvCell } from "../src/middleware/security.js";

describe("OmniPulse Studio Backend", () => {
  let server: Server;
  let baseUrl = "";
  let tempDb = "";

  before(async () => {
    tempDb = path.join(os.tmpdir(), `omnipulse-test-${Date.now()}.json`);
    const env = loadEnv({
      NODE_ENV: "test",
      SESSION_SECRET: "test-session-signature",
      PORT: "4000",
      CORS_ORIGIN: "http://localhost:3000",
      LIVE_SYNC_INTERVAL_SEC: "90",
      DATA_FILE: tempDb,
    });
    const { app } = createApp(env);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = ["http://", "127.0.0.1:", String(addr.port)].join("");
        }
        resolve();
      });
    });
  });

  after(() => {
    server.close();
    if (fs.existsSync(tempDb)) fs.unlinkSync(tempDb);
  });

  it("exposes health check with 90s sync interval", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; syncIntervalSec: number };
    assert.equal(body.status, "ok");
    assert.equal(body.syncIntervalSec, 90);
  });

  it("manages multiple accounts and live views sync", async () => {
    const beforeRes = await fetch(`${baseUrl}/api/live/pulse`);
    const before = (await beforeRes.json()) as { totalLiveViews48h: number; liveSources: unknown[] };
    assert.ok(before.totalLiveViews48h > 0);
    assert.ok(before.liveSources.length > 0);

    const createRes = await fetch(`${baseUrl}/api/accounts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        platform: "instagram",
        handle: "aesthetic_author",
        displayName: "Aesthetic Page",
        externalId: "IG_999111",
        followers: 5400,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { account: { id: string; handle: string } };
    assert.equal(created.account.handle, "@aesthetic_author");

    const syncRes = await fetch(`${baseUrl}/api/live/sync`, { method: "POST" });
    assert.equal(syncRes.status, 200);
    const afterSync = (await syncRes.json()) as { totalLiveViews48h: number; deltaSinceLastSync: number };
    assert.ok(afterSync.totalLiveViews48h > before.totalLiveViews48h);
    assert.ok(afterSync.deltaSinceLastSync > 0);
  });

  it("rejects unsafe SSRF media URLs in scheduler and accepts valid https URLs", async () => {
    const unsafeUrl = ["http://", "127.0.0.1:8080/internal.mp4"].join("");
    const badRes = await fetch(`${baseUrl}/api/schedules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "SSRF Attempt",
        format: "short",
        accountIds: ["acc_yt_main"],
        mediaUrl: unsafeUrl,
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
    });
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/schedules`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Cross-Platform Launch Short",
        caption: "Live now",
        hashtags: "#creator #shorts",
        format: "short",
        accountIds: ["acc_yt_main", "acc_ig_main", "acc_fb_page"],
        mediaUrl: "https://example.com/launch.mp4",
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
    });
    assert.equal(okRes.status, 201);
    const created = (await okRes.json()) as { schedule: { id: string; platforms: string[] } };
    assert.equal(created.schedule.platforms.length, 3);
    const publish = await fetch(baseUrl+"/api/schedules/"+created.schedule.id+"/publish",{method:"POST"});
    assert.equal(publish.status,501);
  });

  it("serves cross-platform analytics desk and neutralizes CSV formula injection", async () => {
    const res = await fetch(`${baseUrl}/api/analytics/desk?range=7d&platform=all`);
    assert.equal(res.status, 200);
    const desk = (await res.json()) as { timeline: unknown[]; platformBreakdown: { youtube: { views: number } } };
    assert.equal(desk.timeline.length, 7);
    assert.ok(desk.platformBreakdown.youtube.views > 0);

    assert.equal(sanitizeCsvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
  });

  it("handles Google OAuth status, unconfigured redirect, and signed Google session cookies", async () => {
    const meBefore = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(meBefore.status, 200);
    const beforeData = (await meBefore.json()) as { authenticated: boolean; googleConfigured: boolean };
    assert.equal(beforeData.authenticated, false);
    assert.equal(beforeData.googleConfigured, false);

    const googleRedirect = await fetch(`${baseUrl}/api/auth/google`, { redirect: "manual" });
    assert.equal(googleRedirect.status, 302);
    assert.match(googleRedirect.headers.get("location") || "", /auth=missing_google_config/);

    const demoRes = await fetch(`${baseUrl}/api/auth/demo`, { method: "POST" });
    assert.equal(demoRes.status, 404);
    assert.equal(demoRes.headers.get("set-cookie"), null);
    const body = Buffer.from(JSON.stringify({id:"user", name:"Test", email:"test@example.com",provider:"google",exp:Date.now()+60000})).toString("base64url");
    const signature = crypto.createHmac("sha256","test-session-signature").update(body).digest("base64url");
    const cookie = "omnipulse_session=" + body + "." + signature;
    const meAfter = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    const afterData = (await meAfter.json()) as { authenticated: boolean; user: { provider: string } | null };
    assert.equal(afterData.authenticated, true);
    assert.equal(afterData.user?.provider, "google");

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, { method: "POST", headers: { Cookie: cookie } });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get("set-cookie") || "", /Max-Age=0/);
  });
});
