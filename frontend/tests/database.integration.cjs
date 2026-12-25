const { after, before, test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

const database = new PGlite();
before(async () => {
  await database.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table public.channel_snapshots (
      id bigint generated always as identity primary key,
      channel_id text not null, views bigint, subscribers bigint,
      video_count bigint, captured_at timestamptz not null
    );
  `);
  for (const name of ["queue.sql", "scale.sql"]) {
    await database.exec(
      readFileSync(join(__dirname, "../database/", name), "utf8"),
    );
  }
});
after(() => database.close());

test("schedule requests replay once and reject a changed body", async () => {
  const key = randomUUID();
  const seed = {
    id: randomUUID(),
    account_id: "channel",
    destination: "a",
    platform: "youtube",
    payload: { title: "Owner's post" },
    run_at: "2030-01-01T12:00:00Z",
    credential: "test-grant",
  };
  const request = (fingerprint, jobs) =>
    database.query(
      "select public.studio_enqueue($1,$2,$3,$4::jsonb) as result",
      ["owner-a", key, fingerprint, JSON.stringify(jobs)],
    );
  const original = (await request("fingerprint", [seed])).rows[0].result;
  const replay = (await request("fingerprint", [{ ...seed, id: randomUUID() }]))
    .rows[0].result;
  const conflict = (await request("different", [seed])).rows[0].result;
  assert.deepEqual(replay, original);
  assert.deepEqual(conflict, { conflict: true });
  assert.equal(original.schedules[0].credential, undefined);
  assert.equal(
    Number(
      (await database.query("select count(*) from public.studio_jobs")).rows[0]
        .count,
    ),
    1,
  );
});

test("cursor paging uses a stable tiebreaker and searches literal text within one owner", async () => {
  const time = "2030-01-02T00:00:00.123456Z";
  const ids = [randomUUID(), randomUUID()].sort();
  await database.query(
    `insert into public.studio_jobs (id,owner_id,account_id,destination,platform,payload,run_at)
    values($1,'paging','c','d','youtube','{"title":"100% clip"}',$3),
          ($2,'paging','c','d','youtube','{"title":"regular"}',$3),
          ($4,'other','c','d','youtube','{"title":"100% other"}',$3)`,
    [...ids, time, randomUUID()],
  );
  const query = (at, id, search) =>
    database.query(
      "select * from public.studio_schedule_page('paging',$1,$2,1,$3)",
      [at, id, search],
    );
  assert.equal((await query(null, null, "")).rows[0].id, ids[0]);
  assert.equal((await query(time, ids[0], "")).rows[0].id, ids[1]);
  assert.equal((await query(null, null, "%")).rows[0].id, ids[0]);
  assert.equal((await query(null, null, "' or 1=1 --")).rows.length, 0);
});

test("snapshot writes batch channels and suppress duplicate rows", async () => {
  const rows = ["one", "two", "one"].map((channel_id) => ({
    channel_id,
    views: 2,
    subscribers: 1,
    video_count: 1,
  }));
  const insert = () =>
    database.query("select public.studio_snapshots($1::jsonb) as inserted", [
      JSON.stringify(rows),
    ]);
  assert.equal((await insert()).rows[0].inserted, 2);
  assert.equal((await insert()).rows[0].inserted, 0);
});

test("rate limits are atomic in the database and publisher RPCs are server-only", async () => {
  const a = await database.query(
    "select public.studio_take_rate('test') as hits",
  );
  const b = await database.query(
    "select public.studio_take_rate('test') as hits",
  );
  assert.equal(a.rows[0].hits, 1);
  assert.equal(b.rows[0].hits, 2);
  const roles = await database.query(`select
    has_function_privilege('anon','public.studio_enqueue(text,uuid,text,jsonb)','execute') as guest,
    has_function_privilege('authenticated','public.studio_schedule_page(text,timestamptz,uuid,int,text)','execute') as client,
    has_function_privilege('service_role','public.studio_snapshots(jsonb)','execute') as server`);
  assert.deepEqual(roles.rows[0], {
    guest: false,
    client: false,
    server: true,
  });
});
