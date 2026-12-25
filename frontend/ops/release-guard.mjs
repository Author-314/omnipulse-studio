import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

const {
  PRODUCTION_ORIGIN,
  VERCEL_PROJECT_ID,
  VERCEL_TEAM_ID,
  VERCEL_TOKEN,
  VERCEL_BYPASS,
  EXPECTED_SHA,
  KNOWN_GOOD_DEPLOYMENT,
} = process.env;

assert.match(EXPECTED_SHA || "", /^[a-f0-9]{40}$/);
assert.match(VERCEL_PROJECT_ID || "", /^prj_[a-zA-Z0-9]+$/);
assert.match(VERCEL_TEAM_ID || "", /^team_[a-zA-Z0-9]+$/);
assert.match(KNOWN_GOOD_DEPLOYMENT || "", /^dpl_[a-zA-Z0-9]+$/);
assert.ok(VERCEL_TOKEN);
const origin = new URL(PRODUCTION_ORIGIN);
assert.equal(origin.protocol, "https:");
const headers = { Authorization: "Bearer " + VERCEL_TOKEN };

async function deployment(id) {
  const response = await fetch(
    "https://api.vercel.com/v13/deployments/" +
      encodeURIComponent(id) +
      "?teamId=" +
      VERCEL_TEAM_ID,
    {
      headers,
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    },
  );
  if (!response.ok) throw new Error("Failed to verify deployment with Vercel.");
  const data = await response.json();
  assert.equal(data.projectId, VERCEL_PROJECT_ID);
  return data;
}
const commit = (deployment) =>
  deployment.gitSource?.sha || deployment.meta?.githubCommitSha;
async function probe(url) {
  const headers =
    VERCEL_BYPASS && url.origin !== origin.origin
      ? { "x-vercel-protection-bypass": VERCEL_BYPASS }
      : {};
  try {
    const response = await fetch(new URL("/api/health", url), {
      headers,
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    return response.ok && (await response.json()).status === "ok";
  } catch {
    return false;
  }
}

const live = await deployment(origin.hostname);
if (commit(live) !== EXPECTED_SHA) {
  console.log("Deployment event is for a different release.");
  process.exit(0);
}
for (let i = 0; i < 3; i++) {
  if (await probe(origin)) {
    console.log("Production health check passed.");
    process.exit(0);
  }
  await sleep(10000);
}
const fallback = await deployment(KNOWN_GOOD_DEPLOYMENT);
assert.equal(fallback.target, "production");
assert.equal(fallback.readyState, "READY");
assert.notEqual(fallback.id, live.id);
assert.match(fallback.url, /^[a-z0-9-]+\.vercel\.app$/);
assert.ok(
  await probe(new URL("https://" + fallback.url)),
  "Known-good deployment did not pass its health check.",
);
assert.equal(
  (await deployment(origin.hostname)).id,
  live.id,
  "Production has changed since the health check.",
);

const rollback = await fetch(
  "https://api.vercel.com/v1/projects/" +
    VERCEL_PROJECT_ID +
    "/rollback/" +
    fallback.id +
    "?teamId=" +
    VERCEL_TEAM_ID,
  {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(10000),
    redirect: "error",
  },
);
if (!rollback.ok)
  throw new Error("Vercel rejected rollback with status " + rollback.status);
for (let i = 0; i < 6; i++) {
  if (
    (await deployment(origin.hostname)).id === fallback.id &&
    (await probe(origin))
  ) {
    throw new Error(
      "Production was rolled back to the verified healthy release.",
    );
  }
  await sleep(5000);
}
throw new Error(
  "Rollback requested. Verify the production alias and health in Vercel.",
);
