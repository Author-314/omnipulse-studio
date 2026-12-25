"use client";
import { useEffect, useState } from "react";
import { apiFetch, type AuthSessionResponse } from "@/lib/api";
export default function Help() {
  const [login, set] = useState(false),
    [message, M] = useState(""),
    [busy, B] = useState(false),
    [nextOffset, setNextOffset] = useState<number | null>(null),
    [loadingTickets, setLoadingTickets] = useState(false),
    [tickets, T] = useState<{ id: string; subject: string; reply?: string }[]>(
      [],
    );
  async function refresh(offset = 0) {
    setLoadingTickets(true);
    try {
      const result = await apiFetch<{
        tickets: typeof tickets;
        nextOffset: number | null;
      }>("/api/tickets?limit=25&offset=" + offset);
      T((previous) =>
        offset
          ? [
              ...previous,
              ...result.tickets.filter(
                (item) => !previous.some((old) => old.id === item.id),
              ),
            ]
          : result.tickets,
      );
      setNextOffset(result.nextOffset);
    } finally {
      setLoadingTickets(false);
    }
  }
  useEffect(() => {
    apiFetch<AuthSessionResponse>("/api/auth/me")
      .then((a) => {
        set(a.authenticated);
        if (a.authenticated) return refresh();
      })
      .catch((e) => M(e.message));
  }, []);
  return (
    <article>
      <h1>Help desk</h1>
      <section className="panel">
        <h2>Common questions</h2>
        <details>
          <summary>Why is my post still scheduled?</summary>
          <p>
            Check the displayed time and destination. The worker runs in
            batches. Processing can take several minutes. For an uncertain
            result, check the platform before sending again.
          </p>
        </details>
        <details>
          <summary>How do I resume a paused post?</summary>
          <p>
            Resume the account in Accounts. In Scheduler, reschedule each paused
            item for a future time. This avoids sending overdue posts
            automatically.
          </p>
        </details>
        <details>
          <summary>Why are views different from YouTube Studio?</summary>
          <p>
            Daily analytics can arrive late. Dashboard snapshot totals only
            cover captured intervals. Content reports distinguish lifetime and
            selected-period views.
          </p>
        </details>
        <details>
          <summary>How do I remove my data?</summary>
          <p>
            Remove pending jobs, disconnect your accounts and submit a ticket
            with the subject “Data deletion”. Include the relevant channel and
            file names. Never include passwords or access tokens.
          </p>
        </details>
        <p>
          <a href="/how-to">Connection and publishing guide</a>
        </p>
      </section>
      {login ? (
        <>
          <form
            className="panel"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              B(true);
              M("");
              try {
                const r = await apiFetch<{ id: string }>("/api/tickets", {
                  method: "POST",
                  body: JSON.stringify(Object.fromEntries(new FormData(form))),
                });
                form.reset();
                M("Ticket saved · " + r.id.slice(0, 8));
                await refresh();
              } catch (e) {
                M((e as Error).message);
              } finally {
                B(false);
              }
            }}
          >
            <h2>Open a ticket</h2>
            <small>
              Studio administrators can read your request and reply here. Leave
              out passwords, tokens and private media links.
            </small>
            <label>
              Subject
              <input required name="subject" maxLength={120} />
            </label>
            <label>
              Details
              <textarea required rows={5} name="message" maxLength={3000} />
            </label>
            <button disabled={busy} className="action">
              Submit ticket
            </button>
          </form>
          {!loadingTickets && !tickets.length && (
            <p>You haven’t opened a support ticket.</p>
          )}
          {tickets.map((t) => (
            <div className="panel" key={t.id}>
              <b>
                {t.subject} · {t.id.slice(0, 8)}
              </b>
              <p>{t.reply || "Awaiting reply"}</p>
            </div>
          ))}
          {nextOffset != null && (
            <button
              className="secondary"
              disabled={busy || loadingTickets}
              onClick={() =>
                refresh(nextOffset).catch((error) => M(error.message))
              }
            >
              Load older tickets
            </button>
          )}
        </>
      ) : (
        <p>
          <a href="/api/auth/google">Sign in</a> to open a support ticket.
        </p>
      )}
      <p role="status">{message}</p>
    </article>
  );
}
