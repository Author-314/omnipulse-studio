"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
  AudioLines,
  ChartNoAxesCombined,
  CalendarDays,
  PanelsTopLeft,
  Users,
  Settings,
  LifeBuoy,
  ShieldCheck,
  LogOut,
  BookOpen,
  Menu,
  Plus,
} from "lucide-react";
import { apiFetch, type AuthSessionResponse } from "@/lib/api";
const links = [
  ["/dashboard", "Dashboard", PanelsTopLeft],
  ["/scheduler", "Scheduler", CalendarDays],
  ["/analytics/hub_overview", "Insights", ChartNoAxesCombined],
  ["/accounts", "Accounts", Users],
  ["/settings", "Settings", Settings],
  ["/help", "Help desk", LifeBuoy],
  ["/how-to", "Setup guide", BookOpen],
  ["/privacy", "Privacy policy", ShieldCheck],
] as const;
export function StudioShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    [open, setOpen] = useState(false),
    [auth, setAuth] = useState<AuthSessionResponse | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    setOpen(false);
    let active = true;
    setError("");
    apiFetch<AuthSessionResponse>("/api/auth/me")
      .then((a) => {
        if (active) setAuth(a);
      })
      .catch(() => {
        if (active)
          setError("Unable to check your session. Refresh to try again.");
      });
    return () => {
      active = false;
    };
  }, [path]);
  const user = auth?.user;
  const logo = (
    <Link className="brand" href={user ? "/dashboard" : "/"}>
      <AudioLines size={32} />
      OmniPulse
    </Link>
  );
  if (path === "/")
    return (
      <div className="home">
        <header>
          {logo}
          <nav>
            <Link href="/how-to">Setup guide</Link>
            <Link href="/help">Help desk</Link>
          </nav>
          <a
            className="secondary"
            href={user ? "/dashboard" : "/api/auth/google"}
          >
            {user ? "Dashboard" : "Sign in"}
          </a>
        </header>
        {children}
      </div>
    );
  const allowed = ["/privacy", "/help", "/how-to"].includes(path);
  return (
    <div className="desk">
      <aside className={open ? "expanded" : ""}>
        <div>
          {logo}
          <button
            className="toggle"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Menu />
          </button>
        </div>
        <nav>
          <Link className="action" href="/scheduler">
            <Plus size={18} />
            New post
          </Link>
          {links.map(([url, label, Icon]) => (
            <Link
              key={url}
              href={url}
              aria-current={
                path.startsWith("/" + url.split("/")[1]) ? "page" : undefined
              }
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <footer>
          {user ? (
            <>
              <span>{user.name}</span>
              <button
                title="Sign out"
                aria-label="Sign out"
                onClick={async () => {
                  try {
                    await apiFetch("/api/auth/logout", { method: "POST" });
                    location.assign("/");
                  } catch {
                    setError("Sign out failed. Try again.");
                  }
                }}
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <a href="/api/auth/google">Sign in with Google</a>
          )}
        </footer>
      </aside>
      <main>
        {error && <p role="alert">{error}</p>}
        {user || allowed ? (
          children
        ) : auth ? (
          <section className="panel">
            <h1>Sign in to your studio</h1>
            <a className="action" href="/api/auth/google">
              Continue with Google
            </a>
          </section>
        ) : (
          !error && "Opening studio…"
        )}
      </main>
    </div>
  );
}
