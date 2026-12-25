// Run with node --test tests/queue.test.cjs in frontend. No live credentials or network.
const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (mod, path) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    path,
  );
Object.assign(process.env, {
  SUPABASE_URL: "https://studio.example",
  SUPABASE_SERVICE_ROLE_KEY: "fake",
  SESSION_SECRET: "test-only",
  CRON_SECRET: "test-only",
});
const { NextRequest } = require("next/server");
const {
  publish,
  seal,
  validateMedia,
  Unconfirmed,
  mediaOrigin,
} = require("../src/lib/server/publish.ts");
const { queue } = require("../src/lib/server/queue.ts");
const { signToken, TOKEN_COOKIE } = require("../src/lib/server/cookies.ts");
const payload = {
  title: "Example",
  format: "video",
  caption: "",
  hashtags: "",
  privacy: "private",
  timezone: "UTC",
  mediaUrl: mediaOrigin() + "test.mp4",
};
const job = {
  id: "abc",
  owner_id: "u",
  account_id: "a",
  destination: "ch",
  credential: seal("grant", "abc", "u"),
  attempts: 1,
  payload,
};
const ok = (data) => Response.json(data);
function mock(t, responses) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push([url, init]);
    if (!responses.length) throw Error("Unexpected request");
    return responses.shift();
  });
  return calls;
}
test("only the configured media bucket is accepted", () => {
  assert.equal(validateMedia(payload.mediaUrl), payload.mediaUrl);
  for (const value of [
    "https://different.example/file.mp4",
    mediaOrigin() + "../other/test.mp4",
    payload.mediaUrl + "?key=test",
  ])
    assert.throws(() => validateMedia(value));
});
test("worker and user authorization checked before storage", async (t) => {
  const calls = mock(t, []);
  for (const path of ["/cron/publish", "/schedules", "/tickets", "/media"]) {
    const res = await queue(
      new NextRequest("https://studio.example/api" + path, { method: "POST" }),
      path,
      null,
      [],
    );
    assert.equal(res.status, 401);
  }
  assert.equal(calls.length, 0);
});
test("encrypted grant cannot move to another owner", async (t) => {
  mock(t, []);
  await assert.rejects(() => publish({ ...job, owner_id: "other" }));
});
test("YouTube checks destination and sends private by default", async (t) => {
  const calls = mock(t, [
    ok({ access_token: "access" }),
    ok({ items: [{ id: "ch" }] }),
    new Response("test", {
      headers: { "content-type": "video/mp4", "content-length": "4" },
    }),
    new Response(null, {
      headers: { location: "https://www.googleapis.com/session" },
    }),
    ok({ id: "yt1" }),
  ]);
  assert.deepEqual(await publish({ ...job, platform: "youtube" }), {
    remote_id: "yt1",
  });
  assert.equal(JSON.parse(calls[3][1].body).status.privacyStatus, "private");
  assert.equal(calls[4][1].method, "PUT");
});
test("Instagram waits for readiness then requires a provider receipt", async (t) => {
  mock(t, [
    ok({ id: "container" }),
    ok({ status_code: "IN_PROGRESS" }),
    ok({ status_code: "FINISHED" }),
    ok({ id: "ig1" }),
  ]);
  const ig = { ...job, platform: "instagram" };
  const created = await publish(ig);
  assert.deepEqual(created, { container: "container" });
  assert.deepEqual(await publish({ ...ig, ...created }), created);
  assert.deepEqual(await publish({ ...ig, ...created }), { remote_id: "ig1" });
});
test("Facebook response without an id is uncertain", async (t) => {
  mock(t, [ok({ access_token: "page" }), ok({ success: true })]);
  await assert.rejects(
    () => publish({ ...job, platform: "facebook" }),
    Unconfirmed,
  );
});
test("bad dates and inactive destinations never reach storage, valid posts omit grants in responses", async (t) => {
  const calls = mock(t, [ok([{ id: "ok" }])]);
  const account = {
    id: "a",
    status: "live",
    platform: "youtube",
    externalId: "ch",
  };
  const post = (ids, date, acc = account) =>
    queue(
      new NextRequest("https://studio.example/api/schedules", {
        method: "POST",
        headers: {
          cookie:
            TOKEN_COOKIE +
            "=" +
            signToken({ refreshToken: "grant" }, process.env.SESSION_SECRET),
        },
        body: JSON.stringify({
          ...payload,
          accountIds: ids,
          scheduledAt: date,
        }),
      }),
      "/schedules",
      { id: "u" },
      [acc],
    );
  const future = new Date(Date.now() + 3600000).toISOString();
  for (const res of [
    await post([], future),
    await post(["a", "invalid"], future),
    await post(["a"], future, { ...account, status: "paused" }),
    await post(["a"], new Date(0).toISOString()),
  ])
    assert.equal(res.status, 400);
  const res = await post(["a", "a"], future);
  assert.equal(res.status, 201);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0][1].body).length, 1);
  assert.equal(calls[0][1].body.includes("grant"), false);
  assert.equal((await res.text()).includes("credential"), false);
});

test("support permissions are assigned by provider subject rather than caller role", async (t) => {
  const { canManageSupport } = require("../src/lib/server/access.ts");
  process.env.STUDIO_SUPPORT_IDS = "admin-sub";
  t.after(() => delete process.env.STUDIO_SUPPORT_IDS);
  assert.equal(canManageSupport({ id: "member", role: "admin" }), false);
  assert.equal(canManageSupport({ id: "admin-sub" }), true);
  const calls = mock(t, []);
  const denied = await queue(
    new NextRequest("https://studio.example/api/support/tickets"),
    "/support/tickets",
    { id: "member" },
    [],
  );
  assert.equal(denied.status, 403);
  assert.equal(calls.length, 0);
});

test("invalid schedule cursors fail before any storage calls", async (t) => {
  const calls = mock(t, []);
  const response = await queue(
    new NextRequest("https://studio.example/api/schedules?cursor=oops"),
    "/schedules",
    { id: "owner" },
    [],
  );
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});
