# OmniPulse Studio rollout

The Vercel project runs Next.js in frontend. Leave NEXT_PUBLIC_API_URL unset. The separate Express server is an in-memory/file demo with simulated analytics. It cannot deliver posts.

## Before release

- Existing Google, Meta, Supabase and session variable names were present on Vercel. The values and provider approvals were not verified. Keep server credentials out of NEXT_PUBLIC_* and source control. Isolate preview data and credentials before testing writes. Production and preview may share the same database.
- Review /privacy with the operator. Add the legal entity, public support email, retention schedule and applicable provider disclosures. Assign an administrator to monitor studio_tickets in Supabase Table Editor and enter responses into reply. There is no email notification service.
- Existing browser-only schedule cookies are not migrated or delivered. Record intended drafts before replacing the old site. Reconnect channels after rollout. The new queue keeps separate rows per destination. Pause holds future posts until individually rescheduled. Disconnect cancels pending work. In-flight requests may complete. Connected account selection remains browser based, up to 12 compact entries, with a single current Google grant and a shared Meta grant per browser. Reconnect the correct identity before retrying.
- Use this version with trusted test users. Before multi-tenant release, add upload quotas, abuse controls, retention cleanup, and more extensive provider testing. Large source files and long-running uploads may exceed function limits.

## Credentials

1. [Google Cloud](https://console.cloud.google.com/apis/credentials) → enable YouTube Data API v3 and YouTube Analytics API. Configure consent screen and testers, then create a Web application OAuth client with redirect https://omnipulse-studio-app.vercel.app/api/auth/google/callback or the actual production origin plus that path. Store GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in [Vercel](https://vercel.com/alphaworks1/omnipulse-studio/settings/environment-variables). Reconnect with upload and analytics consent. [Upload restrictions](https://developers.google.com/youtube/v3/docs/videos/insert) may force private visibility.
2. [Meta](https://developers.facebook.com/apps/) → select the app and configure Facebook Login for Business. Register the same origin plus /api/auth/meta/callback. Set META_APP_ID and META_APP_SECRET. Set META_IG_CONFIG_ID to the Instagram login configuration ID for this app, replacing the legacy fallback. Request pages_show_list, pages_read_engagement, pages_manage_posts and read_insights for Facebook, plus instagram_basic, instagram_manage_insights and instagram_content_publish for Instagram. Use a professional Instagram account and a managed Page. Test with app roles before review. Instagram uses the Facebook Login integration. Direct Instagram Login credentials are unnecessary for this flow.
3. [Supabase](https://supabase.com/dashboard/project/esearjrwgfeysmvjglgh) → database/queue.sql has been applied to the linked project. For a separate environment, run it in SQL Editor. The pre-existing tracked_channels, channel_snapshots and video_snapshots tables are used separately for dashboard history. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server. Keep SESSION_SECRET stable because it protects cookies and queued grants.
4. Storage → create a public bucket named studio-media. Restrict to video/mp4, video/quicktime and image/jpeg and 50 MB or less. Do not grant browser write policies. Signed uploads use a server-generated random path. Public URLs are readable by anyone who gets the link, including when the YouTube copy is private. Use only public-safe originals. Remove files manually after processing and on deletion requests. For confidential assets use a private storage design before rollout.

## Activate only on the intended deployment

Generate a new 32-byte secret in a password manager. Put the same random value in the production Vercel CRON_SECRET and in Supabase Vault as studio_cron. Do not send it through chat or put the value in SQL history. Deploy the reviewed branch to production before starting the schedule. Keep the worker disabled in shared previews.

Enable Supabase Cron and pg_net. Verify the canonical origin does not redirect. In SQL Editor run the following once, replacing the hostname if needed. [Cron documentation](https://supabase.com/docs/guides/cron/quickstart) and [Vault](https://supabase.com/docs/guides/database/vault).

```sql
select cron.schedule('studio-deliver', '* * * * *', $job$
 select net.http_post(
   url := 'https://omnipulse-studio-app.vercel.app/api/cron/publish',
   headers := jsonb_build_object('Authorization','Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name='studio_cron')),
   body := '{}'::jsonb, timeout_milliseconds := 300000
 );
$job$);
```

For independent snapshot polling use a separate scheduled net.http_get to /api/cron/snapshot with the same Authorization header. Check provider quota first. Without polling, dashboard refreshes still collect samples. The scheduling UI checks for a configured secret, not cron health. Check HTTP results in net._http_response and Vercel logs, including 401 and timeout failures. To pause the worker run `select cron.unschedule('studio-deliver');` and suspend intake. Review overdue jobs before restarting.

## Acceptance checks

From frontend run `node --test tests/queue.test.cjs` and `npm run build`. From backend run `npm test` and `npm run build`.

With a test identity and a non-sensitive sample, schedule one private YouTube upload. Confirm a single provider ID, visibility and processing in YouTube Studio. Test Facebook Page video and Instagram Reel separately with approved test destinations. Instagram creation and publishing use separate worker runs. Submitted means the API returned an ID. It does not guarantee public visibility. Uncertain means check the platform before creating a replacement. Pre-delivery network failures are retried, ambiguous transfers are held. The worker claims at most three rows per call. Check an invalid media link, cancelled job, disconnected account, and ticket reply before widening access.
