# OmniPulse scaling and operations

Run `npm ci`, `node --test tests/*.cjs` and `npm run build` from frontend. Use an isolated environment with test provider accounts for publishing checks.

## Deploy in order

1. Run database/scale.sql after database/queue.sql. The new RPCs and tables are server-only. Apply the migration before deploying the frontend that calls them. Existing versions can continue using the original queue schema. The migration adds indexes to existing tables, so plan a suitable maintenance window if those tables grow large.
2. Keep Google, Meta, Supabase service-role and session secrets in server environment variables. Use independent values for staging and production. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from an Upstash Redis database in the app region. Vercel Marketplace connections that set KV_REST_API_URL and KV_REST_API_TOKEN also work. Separate production and preview Redis instances.
3. Confirm the existing authenticated `POST /api/cron/publish` runs every minute. “Publish now” enqueues work due immediately. Postgres claims jobs with row locks, so multiple worker calls can run without claiming the same row. Increase worker capacity only after testing Instagram and YouTube limits. Check the uncertain queue for ambiguous platform outcomes before replaying.
4. In Supabase Cron, schedule the following maintenance SQL hourly. Keep the seven-day idempotency window consistent with any client that may retry a request.

```sql
delete from public.studio_rate_windows where expires_at < now() - interval '1 hour';
delete from public.studio_schedule_requests where created_at < now() - interval '7 days';
delete from public.channel_snapshots where captured_at < now() - interval '50 hours';
```

## Request and access behavior

- YouTube Analytics reports cache for 45 seconds by provider grant and normalized query. Auth errors do not cache. Redis also tracks short provider outage windows. Schedule data and auth responses are private and the CDN does not cache them.
- Rate limits use Redis, or the server-only Supabase RPC if Redis is unavailable. Production mutations fail with 503 when neither store responds. Reads continue. Standard traffic uses Vercel routing and load balancing. Next instances share no in-process mutable queue or limiter state.
- Schedules use keyset pagination and literal title, platform and status search. Tickets use bounded offset pages. The content report retains YouTube API pagination. Schedule creates accept a UUID Idempotency-Key. Requests without the header still work for legacy callers. Use the same key and request body when retrying. A reused key with a different body receives 409.
- OAuth handles authentication. There is no local password table or password login to migrate to Argon2id. The owner predicate stays on all queue and ticket access. To authorize a support operator set `STUDIO_SUPPORT_IDS` to their stable provider subject, available as user.id in their own authenticated /api/auth/me response. Support operators can read /api/support/tickets and reply with PATCH /api/support/tickets/<id>. The role grants no access to other members’ schedules.
- Next serves responsive thumbnail sizes and negotiates WebP for allowlisted provider image hosts. Original files stay available in their publishing format. For example Instagram photo publishing requires its supported JPEG input. Unrecognized external hosts use lazy-loaded browser images. Vercel negotiates Brotli automatically for eligible assets.

## Observability

Next registers OpenTelemetry and emits a request span and duration histogram with a route group, HTTP method and status. Outbound fetch tracing is disabled to keep provider query tokens out of spans. JSON request logs include ID, route group, status and elapsed_ms without request bodies or credentials. For ongoing p95, configure a Vercel Observability p95 query grouped by Function Route, or use the tracing backend histogram with a five-minute window and a minimum sample count. For exported newline-delimited runtime logs, run `node ops/p95.mjs < request-logs.jsonl` from frontend. Set thresholds from the initial baseline and track worker and interactive routes separately.

Vercel returned 402 for the live p95 query on the current plan. The optional GitHub job `STUDIO_LATENCY_MONITOR=true` samples production /api/health hourly and marks the check failed if it breaches `STUDIO_LATENCY_BUDGET_MS` (default 2000) or returns an error. This is a synthetic probe, separate from application-wide request percentiles.

## Automated backups and rollbacks

The Studio operations workflow has two opt-in jobs. GitHub repository variables enable them. GitHub environment secrets hold credentials. Check restrictions and run a staging drill first.

- Backups run daily after you set `STUDIO_BACKUP_ENABLED=true`. In the studio-backup environment, add `STUDIO_BACKUP_DB_URL` and Supabase Storage S3 credentials `STUDIO_STORAGE_KEY_ID`, `STUDIO_STORAGE_SECRET_KEY`. Set `STUDIO_STORAGE_REGION`, `STUDIO_STORAGE_S3_URL` and `STUDIO_BACKUP_AGE_RECIPIENT`. Keep the corresponding age private key in your backup key store. The workflow exports public schema and data and copies studio-media, encrypts the archive before upload, and retains it for 14 days. Restore testing needs a separate Supabase project. Save Vercel secrets and Cron Vault values separately. A Supabase database backup alone does not cover stored files.
- Automated rollback runs only when `STUDIO_AUTO_ROLLBACK=true` and GitHub receives a successful Production deployment status for main. In studio-production, add `STUDIO_PRODUCTION_ORIGIN`, `STUDIO_VERCEL_PROJECT_ID`, `STUDIO_VERCEL_TEAM_ID`, `STUDIO_KNOWN_GOOD_DEPLOYMENT` and secret `STUDIO_VERCEL_TOKEN`. Set `STUDIO_VERCEL_BYPASS` if preview protection covers the immutable known-good URL. The check verifies that the production alias is on the triggering commit, retries health, confirms the fallback itself is healthy, and checks production again before rolling back. The workflow never rolls back schema migrations. Keep the fallback compatible with the current migration.
