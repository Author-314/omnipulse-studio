import crypto from "node:crypto";
import type { Platform } from "./types";
import { getSecret } from "./cookies";
import { getSupabaseConfig } from "./supabase";

export type Payload = {
  title: string;
  caption: string;
  hashtags: string;
  mediaUrl: string;
  format: "video" | "short" | "post";
  timezone: string;
  privacy: "public" | "private" | "unlisted";
};
export type Job = {
  id: string;
  owner_id: string;
  account_id: string;
  destination: string;
  platform: Platform;
  payload: Payload;
  credential: string;
  container?: string;
  attempts: number;
};
export class InputError extends Error {}
export class Unconfirmed extends Error {}
export function mediaOrigin() {
  return getSupabaseConfig()?.url + "/storage/v1/object/public/studio-media/";
}
export function validateMedia(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new InputError("Enter the full public media link.");
  }
  if (
    !getSupabaseConfig() ||
    url.protocol !== "https:" ||
    !url.href.startsWith(mediaOrigin()) ||
    url.search ||
    url.hash ||
    /%2e|%2f|%5c/i.test(url.pathname) ||
    url.href.length > 2048
  )
    throw new InputError(
      "Use a public file from the studio-media bucket without query parameters.",
    );
  return url.href;
}
// Bind each grant to its job and owner. Never send the encrypted grant to the client.
function key() {
  return crypto
    .createHmac("sha256", getSecret())
    .update("studio-jobs-v1")
    .digest();
}
export function seal(token: string, id: string, owner: string) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(id + ":" + owner));
  return Buffer.concat([
    iv,
    cipher.update(token),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(j: Job) {
  const buf = Buffer.from(j.credential, "base64");
  const cipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key(),
    buf.subarray(0, 12),
  );
  cipher.setAAD(Buffer.from(j.id + ":" + j.owner_id));
  cipher.setAuthTag(buf.subarray(-16));
  return Buffer.concat([
    cipher.update(buf.subarray(12, -16)),
    cipher.final(),
  ]).toString();
}
async function request(url: string, init: RequestInit = {}, final = false) {
  try {
    const res = await fetch(url, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(final ? 135000 : 15000),
      ...init,
    });
    if (!res.ok) {
      if (final && res.status >= 500) throw new Unconfirmed();
      if (res.status >= 500 || res.status === 429) throw new Error("Provider temporarily unavailable");
      throw new InputError(
        "Provider returned " +
          res.status +
          ". Check account permissions and media requirements.",
      );
    }
    return res;
  } catch (e) {
    if (e instanceof InputError) throw e;
    if (final) throw new Unconfirmed();
    throw new Error("Network failure");
  }
}
function auth(token: string) {
  return { Authorization: "Bearer " + token };
}
async function receipt(res: Response) {
  const data = await res.json().catch(() => null);
  if (!data?.id) throw new Unconfirmed();
  return { remote_id: String(data.id) };
}
export async function publish(
  j: Job,
): Promise<{ remote_id: string } | { container: string }> {
  const token = open(j),
    p = j.payload,
    url = validateMedia(p.mediaUrl);
  const description = [p.caption, p.hashtags].filter(Boolean).join("\n");
  if (j.platform === "youtube") {
    const access = await (
      await request("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: process.env.GOOGLE_CLIENT_ID || "",
          client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
          refresh_token: token,
        }),
      })
    ).json();
    if (!access.access_token) throw new InputError("Reconnect YouTube.");
    const headers = auth(access.access_token);
    const channels = await (
      await request(
        "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",
        { headers },
      )
    ).json();
    if (channels.items?.[0]?.id !== j.destination)
      throw new InputError("Reconnect the selected YouTube channel.");
    const media = await request(url);
    const length = Number(media.headers.get("content-length"));
    const type = media.headers.get("content-type")?.split(";")[0] || "";
    if (!media.body || !length || !type.startsWith("video/"))
      throw new InputError("Expected a video with a known file size.");
    const start = await request(
      "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "X-Upload-Content-Length": String(length),
          "X-Upload-Content-Type": type,
        },
        body: JSON.stringify({
          snippet: { title: p.title, description, categoryId: "22" },
          status: { privacyStatus: p.privacy },
        }),
      },
    );
    const location = new URL(start.headers.get("location") || "");
    if (
      location.protocol !== "https:" ||
      !location.hostname.endsWith(".googleapis.com")
    )
      throw new InputError("Invalid upload destination.");
    return receipt(
      await request(
        location.href,
        {
          method: "PUT",
          headers: {
            ...headers,
            "Content-Type": type,
            "Content-Length": String(length),
          },
          body: media.body,
          duplex: "half",
        } as RequestInit,
        true,
      ),
    );
  }
  const graph = "https://graph.facebook.com/v22.0/";
  const base = graph + encodeURIComponent(j.destination);
  const caption = [p.title, description].filter(Boolean).join("\n");
  if (j.platform === "facebook") {
    const page = await (
      await request(base + "?fields=access_token", { headers: auth(token) })
    ).json();
    if (!page.access_token)
      throw new InputError("Reconnect your Facebook Page.");
    const photo = p.format === "post";
    const params = photo
      ? new URLSearchParams({ url, caption })
      : new URLSearchParams({ file_url: url, title: p.title, description });
    return receipt(
      await request(
        base + (photo ? "/photos" : "/videos"),
        { method: "POST", headers: auth(page.access_token), body: params },
        true,
      ),
    );
  }
  const headers = auth(token);
  if (!j.container) {
    const body =
      p.format === "post"
        ? new URLSearchParams({ image_url: url, caption })
        : new URLSearchParams({ media_type: "REELS", video_url: url, caption });
    const created = await (
      await request(base + "/media", { method: "POST", headers, body })
    ).json();
    if (!created.id)
      throw new InputError("Instagram did not accept the media.");
    return { container: String(created.id) };
  }
  const status = await (
    await request(
      graph + encodeURIComponent(j.container) + "?fields=status_code",
      { headers },
    )
  ).json();
  if (status.status_code === "IN_PROGRESS" && j.attempts < 30)
    return { container: j.container };
  if (status.status_code === "PUBLISHED") throw new Unconfirmed();
  if (status.status_code !== "FINISHED")
    throw new InputError("Instagram could not process this media.");
  return receipt(
    await request(
      base + "/media_publish",
      {
        method: "POST",
        headers,
        body: new URLSearchParams({ creation_id: j.container }),
      },
      true,
    ),
  );
}
