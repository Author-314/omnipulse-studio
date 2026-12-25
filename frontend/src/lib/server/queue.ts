import crypto from "node:crypto";
import { canManageSupport } from "./access";
import { fingerprint, CircuitOpen, withCircuit } from "./redis";
import { isRequestKey, pageCursor, pageSize, readCursor } from "./pagination";
import { NextRequest, NextResponse as R } from "next/server";
import { readMetaTokenCookie, readTokenCookie } from "./cookies";
import type { ConnectedAccount, SessionUser } from "./types";
import { sbFetch, getSupabaseConfig } from "./supabase";
import {
  publish,
  seal,
  validateMedia,
  InputError,
  Unconfirmed,
  mediaOrigin,
  type Job,
  type Payload,
} from "./publish";
const fail = (error: string, status = 400) => R.json({ error }, { status });
const fields = "id,account_id,platform,payload,state,run_at,error,remote_id";
async function db(path: string, method = "GET", body?: unknown) {
  const res = await sbFetch(path, {
    method,
    cache: "no-store",
    headers: { Prefer: "return=representation" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res?.ok) throw new Error("Storage unavailable");
  return res.json();
}
async function deliver(job: Job) {
  let change;
  try {
    const result = await withCircuit(
      job.platform,
      () => publish(job),
      (error) => !(error instanceof InputError),
    );
    change =
      "container" in result
        ? { ...result, state: "checking", run_at: new Date(Date.now() + 45000) }
        : { ...result, state: "submitted", credential: null };
  } catch (e) {
    change =
      e instanceof CircuitOpen
        ? {
            state: job.container ? "checking" : "scheduled",
            run_at: new Date(Date.now() + 60000),
            attempts: Math.max(0, job.attempts - 1),
            error: "Provider temporarily unavailable. Retrying.",
          }
        : e instanceof Unconfirmed
          ? {
              state: "uncertain",
              credential: null,
              error:
                "Check the platform before posting again. No confirmation received.",
            }
          : !(e instanceof InputError) && job.attempts < 3
            ? {
                state: job.container ? "checking" : "scheduled",
                run_at: new Date(Date.now() + 60000),
                error: "Retrying connection",
              }
            : {
                state: "failed",
                credential: null,
                error:
                  e instanceof InputError
                    ? e.message
                    : "Could not connect. Reconnect the account and try again.",
              };
  }
  return (
    await db(
      "studio_jobs?id=eq." + job.id + "&state=eq.processing&select=" + fields,
      "PATCH",
      { error: null, ...change },
    )
  )[0];
}
export async function pauseJobs(owner: string, id: string, remove = false) {
  if (!getSupabaseConfig()) return true;
  try {
    const filter =
      "studio_jobs?owner_id=eq." +
      encodeURIComponent(owner) +
      "&account_id=eq." +
      encodeURIComponent(id);
    if ((await db(filter + "&state=eq.processing&select=id")).length)
      return false;
    await db(
      filter + "&state=in.(scheduled,checking,paused)&select=id",
      "PATCH",
      remove
        ? { state: "failed", credential: null, error: "Account disconnected" }
        : { state: "paused" },
    );
    return true;
  } catch {
    return false;
  }
}
function parseOffset(value: string | null) {
  return value && /^\d{1,5}$/.test(value) ? Number(value) : 0;
}
function date(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.endsWith("Z") ||
    !(Date.parse(value) > Date.now())
  )
    throw new InputError("Choose a future time.");
  return new Date(value).toISOString();
}
function field(value: unknown, max: number, required = false) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    (required && !value.trim())
  )
    throw new InputError("Check the required fields and text lengths.");
  return value.trim();
}
export async function queue(
  req: NextRequest,
  path: string,
  user: SessionUser | null,
  accounts: ConnectedAccount[],
) {
  const method = req.method;
  try {
    if (path === "/cron/publish") {
      if (
        method !== "POST" ||
        !process.env.CRON_SECRET ||
        req.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
      )
        return fail("Unauthorized", 401);
      const jobs: Job[] = await db("rpc/claim_studio_jobs", "POST", {});
      await Promise.all(jobs.map(deliver));
      return R.json({ processed: jobs.length });
    }
    if (!user) return fail("Sign in first.", 401);
    const owner = "owner_id=eq." + encodeURIComponent(user.id);
    const body =
      method === "GET" ? {} : ((await req.json().catch(() => null)) ?? {});
    if (path === "/support/tickets" || path.startsWith("/support/tickets/")) {
      if (!canManageSupport(user)) return fail("Forbidden", 403);
      if (path === "/support/tickets" && method === "GET") {
        const limit = pageSize(req.nextUrl.searchParams.get("limit"));
        return R.json({
          tickets: await db(
            "studio_tickets?select=id,subject,message,reply,created_at&order=created_at.desc,id.desc&limit=" +
              limit,
          ),
        });
      }
      const ticketId = path.split("/").at(-1) || "";
      if (method === "PATCH" && isRequestKey(ticketId)) {
        const [ticket] = await db(
          "studio_tickets?id=eq." + ticketId + "&select=id,reply",
          "PATCH",
          { reply: field(body.reply, 3000, true) },
        );
        return ticket ? R.json({ ticket }) : fail("Ticket not found", 404);
      }
      return fail("Unsupported operation", 405);
    }
    if (path === "/tickets") {
      if (method === "GET") {
        const limit = pageSize(req.nextUrl.searchParams.get("limit"));
        const offset = parseOffset(req.nextUrl.searchParams.get("offset"));
        const tickets = await db(
          "studio_tickets?" +
            owner +
            "&select=id,subject,reply,created_at&order=created_at.desc,id.desc&limit=" +
            (limit + 1) +
            "&offset=" +
            offset,
        );
        return R.json({
          tickets: tickets.slice(0, limit),
          nextOffset: tickets.length > limit ? offset + limit : null,
        });
      }
      if (method === "POST") {
        const id = crypto.randomUUID();
        await db("studio_tickets", "POST", {
          id,
          owner_id: user.id,
          email: user.email,
          subject: field(body.subject, 120, true),
          message: field(body.message, 3000, true),
        });
        return R.json({ id }, { status: 201 });
      }
      return fail("Unsupported method", 405);
    }
    const enabled = Boolean(
      process.env.CRON_SECRET && process.env.SESSION_SECRET,
    );
    if (!enabled && method !== "GET")
      return fail("Publishing is offline until the worker is configured.", 503);
    if (path === "/media" && method === "POST") {
      const cfg = getSupabaseConfig();
      const ext = field(body.extension, 4, true).toLowerCase();
      if (!cfg || !["jpg", "jpeg", "mp4", "mov"].includes(ext))
        return fail("Choose an MP4, MOV or JPEG file.");
      const key = crypto.randomUUID() + "." + ext;
      const res = await fetch(
        cfg.url + "/storage/v1/object/upload/sign/studio-media/" + key,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: {
            apikey: cfg.key,
            Authorization: "Bearer " + cfg.key,
            "Content-Type": "application/json",
          },
          body: "{}",
        },
      );
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.url?.startsWith("/object/upload/sign/")) throw Error();
      return R.json({
        upload: cfg.url + "/storage/v1" + data.url,
        url: mediaOrigin() + key,
      });
    }
    const table = "studio_jobs?" + owner;
    if (path === "/schedules" && method === "GET") {
      const limit = pageSize(req.nextUrl.searchParams.get("limit"));
      const q = (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 100);
      let cursor;
      try {
        cursor = readCursor(req.nextUrl.searchParams.get("cursor"));
      } catch {
        return fail("Invalid pagination cursor.");
      }
      const rows = await db("rpc/studio_schedule_page", "POST", {
        p_owner: user.id,
        p_after_at: cursor?.at ?? null,
        p_after_id: cursor?.id ?? null,
        p_limit: limit + 1,
        p_search: q,
      });
      const schedules = rows.slice(0, limit);
      const last = schedules.at(-1);
      return R.json({
        schedules,
        nextCursor:
          rows.length > limit && last ? pageCursor(last.run_at, last.id) : null,
        enabled,
        origin: mediaOrigin(),
      });
    }
    const active = (id: string) => {
      const a = accounts.find((a) => a.id === id && a.status === "live");
      if (!a) throw new InputError("Select connected, active destinations.");
      return a;
    };
    function grant(a: ConnectedAccount, id: string, when: string) {
      const meta = readMetaTokenCookie(req);
      const token =
        a.platform === "youtube"
          ? readTokenCookie(req)?.refreshToken
          : meta?.accessToken;
      if (
        !token ||
        (a.platform !== "youtube" &&
          meta?.expiresAt &&
          meta.expiresAt <= Date.parse(when))
      )
        throw new InputError(
          "Reconnect " + a.platform + " for this scheduled date.",
        );
      return seal(token, id, user!.id);
    }
    if (path === "/schedules" && method === "POST") {
      if (!process.env.CRON_SECRET || !process.env.SESSION_SECRET)
        return fail(
          "Publishing is disabled until the worker is configured.",
          503,
        );
      if (
        !Array.isArray(body.accountIds) ||
        !body.accountIds.length ||
        body.accountIds.length > 12
      )
        return fail("Select at least one destination.");
      const key = req.headers.get("idempotency-key");
      if (key && !isRequestKey(key)) return fail("Invalid idempotency key.");
      const digest = fingerprint(JSON.stringify(body));
      if (key) {
        const [existing] = await db(
          "studio_schedule_requests?" +
            owner +
            "&request_key=eq." +
            key +
            "&select=fingerprint,response",
        );
        if (existing) {
          if (existing.fingerprint !== digest)
            return fail(
              "This idempotency key belongs to a different schedule request.",
              409,
            );
          if (existing.response)
            return R.json({ schedules: existing.response }, { status: 201 });
        }
      }
      const targets = Array.from(new Set<string>(body.accountIds)).map(active);
      const run_at = date(body.scheduledAt);
      if (
        !["video", "short", "post"].includes(body.format) ||
        !["private", "unlisted", "public"].includes(body.privacy)
      )
        return fail("Choose format and YouTube visibility.");
      const payload: Payload = {
        title: field(body.title, 100, true),
        caption: field(body.caption ?? "", 1800),
        hashtags: field(body.hashtags ?? "", 250),
        mediaUrl: validateMedia(body.mediaUrl),
        format: body.format,
        timezone: field(body.timezone, 80, true),
        privacy: body.privacy,
      };
      if (
        payload.format === "post" &&
        targets.some((a) => a.platform === "youtube")
      )
        return fail("YouTube requires a video.");
      if (
        !(payload.format === "post" ? /\.jpe?g$/i : /\.(mp4|mov)$/i).test(
          payload.mediaUrl,
        )
      )
        return fail("Match the media file to the selected format.");
      const jobs = targets.map((a) => {
        const id = crypto.randomUUID();
        return {
          id,
          owner_id: user.id,
          account_id: a.id,
          platform: a.platform,
          destination: a.externalId,
          payload,
          run_at,
          credential: grant(a, id, run_at),
        };
      });
      if (key) {
        const result = await db("rpc/studio_enqueue", "POST", {
          p_owner: user.id,
          p_key: key,
          p_fingerprint: digest,
          p_jobs: jobs,
        });
        if (result.conflict)
          return fail(
            "This idempotency key belongs to a different schedule request.",
            409,
          );
        return R.json(result, { status: 201 });
      }
      return R.json(
        { schedules: await db("studio_jobs?select=" + fields, "POST", jobs) },
        { status: 201 },
      );
    }
    const match = path.match(/^\/schedules\/([a-f\d-]{36})(\/publish)?$/);
    if (!match || !isRequestKey(match[1]))
      return fail("Unknown operation", 404);
    const row = table + "&id=eq." + match[1];
    const conflict = () =>
      fail("This item has changed. Refresh your queue.", 409);
    if (method === "DELETE")
      return (await db(row + "&state=neq.processing&select=id", "DELETE"))
        .length
        ? new R(null, { status: 204 })
        : conflict();
    const job = (
      await db(row + "&select=account_id,destination,platform,state")
    )[0];
    if (!job || !["scheduled", "failed", "paused"].includes(job.state))
      return conflict();
    const account = active(job.account_id);
    if (
      account.externalId !== job.destination ||
      account.platform !== job.platform
    )
      return conflict();
    const filter = row + "&state=eq." + job.state;
    if (method === "PATCH") {
      const run_at = date(body.scheduledAt);
      const rows = await db(filter + "&select=" + fields, "PATCH", {
        run_at,
        state: "scheduled",
        credential: grant(account, match[1], run_at),
        attempts: 0,
        error: null,
        container: null,
      });
      return rows.length ? R.json({ schedule: rows[0] }) : conflict();
    }
    if (method === "POST" && match[2]) {
      const now = new Date().toISOString();
      const [scheduled] = await db(filter + "&select=" + fields, "PATCH", {
        state: "scheduled",
        run_at: now,
        credential: grant(account, match[1], now),
        attempts: 0,
        error: null,
        container: null,
      });
      return scheduled
        ? R.json({ schedule: scheduled }, { status: 202 })
        : conflict();
    }
    return fail("Unsupported operation", 405);
  } catch (e) {
    return e instanceof InputError
      ? fail(e.message)
      : fail(
          "Studio storage is unavailable. Check the database setup and refresh before trying again.",
          503,
        );
  }
}
