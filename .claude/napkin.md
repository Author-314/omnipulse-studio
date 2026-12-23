# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-23] GitHub MCP Server looks "disconnected" after context compaction**
   Do instead: Check `<available_deferred_tools>` and call `retriever:expand_tools` with the exact `custom_mcp__67734afb23931165000663390f6940fe066c4ce664322e1b:<tool>` names (`push_files`, `get_commit`, `get_file_contents`); if not listed there, call `lookup_skills(["system:custom-mcp-67734afb23931165000663390f6940fe066c4ce664322e1b-mcp"])`. Never claim it disconnected without checking both.
2. **[2026-12-23] Claiming a Vercel deploy is live without checking the new bundle**
   Do instead: Poll `https://omnipulse-studio-app.vercel.app/api/health`, `/accounts`, and the built JS chunk for a new string marker before confirming a deploy is live.
3. **[2026-12-23] Silent OAuth error wipe on `/accounts`**
   Do instead: Keep `oauthError` in its own React state separate from `load()`'s `error` state so `load()` calling `setError("")` never clears `?error=...` banners after redirect.
4. **[2026-12-23] 4KB browser cookie limit silently drops `omnipulse_accounts` when importing multiple Facebook Pages**
   Do instead: In `writeAccountsCookie`, replace long signed Meta `scontent` avatar URLs with `https://graph.facebook.com/v21.0/{id}/picture?type=normal`, re-hydrate `permissions` in `readAccountsCookie`, and enforce a strict `<3800`-byte cap before `Set-Cookie`.

## Domain Behavior Guardrails
1. **[2026-12-23] Meta `/me/accounts` returns `[]` even when user ticks Facebook Pages**
   Do instead: Pass `auth_type=rerequest`, request platform-specific fields only (never request `instagram_business_account` on Facebook-only tokens), fall back to `debug_token` → `granular_scopes.target_ids` to fetch Pages directly by ID, and display `/me/permissions` granted scopes when 0 Pages return.
2. **[2026-12-23] Instagram accounts not linked to a Facebook Page won't show in standard Facebook Login**
   Do instead: Use Meta's Instagram API with Unified Login (`config_id=2202486907308054`, `prompt=login`, `override_default_response_type=true`, no `scope` param) and fetch accounts via `GET /me/assigned_instagram_accounts`.
3. **[2026-12-23] Instagram views scraping returns `0` on Graph API v21.0 or `values[0]`-only parsing**
   Do instead: Query `graph.facebook.com/v22.0`, read `row.total_value?.value ?? row.values?.[0]?.value`, fall back per media item through `views,reach,saved,shares` → `views,reach` → `views` → `plays,reach` plus `views`/`total_views` at the account level, and surface Graph API errors in `/accounts` and `/analytics/hub_overview` banners.
4. **[2026-12-23] Zero fake or simulated data**
   Do instead: Never leave mock/seeded/simulated accounts, views, or counters anywhere in the app.
5. **[2026-12-23] Never commit secrets to GitHub**
   Do instead: Keep `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `SESSION_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` exclusively in Vercel Environment Variables.

## User Directives
1. **[2026-12-23] Coding workflow & tone**
   Do instead: Always apply `ponytail` (smallest complete change, crisp one-read reply ending with 1-2 lines on what wasn't checked and any risk), `systematic-debugging`, `verification-before-completion`, and `napkin` on every coding task.
