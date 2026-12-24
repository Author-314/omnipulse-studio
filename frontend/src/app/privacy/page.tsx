export default function Privacy() {
  return (
    <article>
      <h1>Privacy policy</h1>
      <p>
        This page describes how this installation of OmniPulse Studio handles
        information when you connect accounts, view reports, schedule posts or
        ask for support.
      </p>
      <h2>Account access</h2>
      <p>
        We use your provider ID, profile, email, channel or Page details, and
        authorization tokens to identify you, retrieve statistics and send posts
        you schedule. YouTube features use YouTube API Services. See the{" "}
        <a href="https://policies.google.com/privacy">Google Privacy Policy</a>,{" "}
        <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>{" "}
        and{" "}
        <a href="https://www.facebook.com/privacy/policy/">
          Meta Privacy Policy
        </a>
        .
      </p>
      <h2>Storage and sharing</h2>
      <p>
        Vercel runs the application. Supabase stores tracking credentials,
        historical activity, scheduled content, media, and support requests
        including your email. Selected platforms receive the media and metadata
        needed to publish. Original uploads are accessible to anyone with the
        public file link, regardless of destination visibility.
      </p>
      <p>
        This browser stores signed session and connection cookies for up to
        seven days per renewal. Preferences stay in browser storage until
        cleared. Signing out clears connection cookies. Jobs can still run after
        you sign out.
      </p>
      <h2>Retention and deletion</h2>
      <p>
        Job credentials are encrypted and removed after a final outcome. Job
        history stays until removed. Removing a queue entry does not delete
        uploaded files or posts on other services. Historical snapshots, uploads
        and support tickets have no automatic expiry in this version.
      </p>
      <p>
        Use <a href="/accounts">Accounts</a> to disconnect, then revoke access
        in{" "}
        <a href="https://myaccount.google.com/connections">
          Google connections
        </a>{" "}
        or{" "}
        <a href="https://www.facebook.com/settings?tab=business_tools">
          Meta business integrations
        </a>
        . Delete published posts directly on the relevant service.
      </p>
      <h2>Contact and requests</h2>
      <p>
        For access, correction or deletion, contact the studio administrator
        through the <a href="/help">Help desk</a>. Include the affected channel
        and request type. If you cannot sign in, contact the operator who
        provided your studio access.
      </p>
    </article>
  );
}
