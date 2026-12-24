export default function Guide() {
  return (
    <article>
      <h1>Setup guide</h1>
      <section className="panel">
        <h2>Connect your channels</h2>
        <p>
          Sign in with the Google account that owns your channel. In{" "}
          <a href="/accounts">Accounts</a>, connect a Facebook Page or Instagram
          professional account. Grant publishing and insights permissions for
          each destination.
        </p>
        <h2>Schedule your first post</h2>
        <p>
          In <a href="/scheduler">Scheduler</a>, select destinations and upload
          a public-safe file. Choose a local time and check visibility. Start
          with a private YouTube test. Confirm the receipt and processing result
          in YouTube Studio.
        </p>
      </section>
      <h2>For studio administrators</h2>
      <p>
        Put secrets in Vercel project settings under Environment Variables. Keep
        production credentials separate from preview. Redeploy after changes.
      </p>
      <details open>
        <summary>Google and YouTube</summary>
        <p>
          In{" "}
          <a href="https://console.cloud.google.com/apis/library">
            Google Cloud
          </a>
          , enable YouTube Data API v3 and YouTube Analytics API. Set up the
          consent screen, test users and a Web application OAuth client. Append
          /api/auth/google/callback to your exact site origin for the authorized
          redirect. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.
        </p>
      </details>
      <details>
        <summary>Facebook and Instagram</summary>
        <p>
          In{" "}
          <a href="https://developers.facebook.com/apps/">
            Meta for Developers
          </a>
          , configure Facebook Login for Business with your site origin plus
          /api/auth/meta/callback. Set META_APP_ID, META_APP_SECRET and the
          Instagram configuration ID in META_IG_CONFIG_ID. Enable Page listing,
          reading, publishing and insights, plus Instagram basic, insights and
          content publishing. Complete required reviews before opening access to
          other users.
        </p>
      </details>
      <details>
        <summary>Publishing worker and storage</summary>
        <p>
          See frontend/OPERATIONS.md in the repository. Configure the Supabase
          tables, public studio-media bucket, stable SESSION_SECRET, and a
          separate CRON_SECRET. Schedule an authenticated POST to
          /api/cron/publish every minute. Check for successful responses before
          accepting posts.
        </p>
      </details>
      <p>
        <a href="/help">Get help</a> · <a href="/privacy">Privacy policy</a>
      </p>
    </article>
  );
}
