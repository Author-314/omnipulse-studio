"use client";
import { useState, useEffect } from "react";
import { apiFetch, type AuthSessionResponse } from "@/lib/api";
export default function Settings() {
  const [lead, L] = useState("60"),
    [visibility, V] = useState("private"),
    [range, D] = useState("28d"),
    [msg, M] = useState(""),
    [email, E] = useState("");
  useEffect(() => {
    L(localStorage.getItem("lead") || "60");
    V(localStorage.getItem("visibility") || "private");
    D(localStorage.getItem("range") || "28d");
    apiFetch<AuthSessionResponse>("/api/auth/me")
      .then((r) => E(r.user?.email || ""))
      .catch(() => M("Unable to load profile."));
  }, []);
  return (
    <article>
      <h1>Settings</h1>
      <section className="panel">
        <h2>Profile</h2>
        <p>
          {email} · {Intl.DateTimeFormat().resolvedOptions().timeZone}
        </p>
        <p>
          Post times follow your device’s time zone.{" "}
          <a href="/accounts">Manage connections</a>
        </p>
      </section>
      <form
        className="panel"
        onChange={() => M("")}
        onSubmit={(e) => {
          e.preventDefault();
          try {
            localStorage.setItem("lead", lead);
            localStorage.setItem("visibility", visibility);
            localStorage.setItem("range", range);
            M("Saved on this browser.");
          } catch {
            M("Browser storage unavailable.");
          }
        }}
      >
        <h2>Defaults for this browser</h2>
        <label>
          Schedule new posts
          <select value={lead} onChange={(e) => L(e.target.value)}>
            {[15, 30, 60, 120, 1440].map((n) => (
              <option key={n} value={n}>
                {n >= 60
                  ? n / 60 + (n === 60 ? " hour" : " hours")
                  : n + " minutes"}{" "}
                from now
              </option>
            ))}
          </select>
        </label>
        <label>
          YouTube visibility
          <select value={visibility} onChange={(e) => V(e.target.value)}>
            {["private", "unlisted", "public"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          YouTube reporting window
          <select value={range} onChange={(e) => D(e.target.value)}>
            {[7, 28, 90, 365].map((d) => (
              <option key={d} value={d + "d"}>
                {d} days
              </option>
            ))}
          </select>
        </label>
        <button className="action">Save preferences</button>
        <span role="status">{msg}</span>
      </form>
      <p>
        <a href="/privacy">Data and privacy</a> ·{" "}
        <a href="/help">Request data deletion</a>
      </p>
    </article>
  );
}
