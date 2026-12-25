"use client";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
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
      <span className="brand-mark">
        <AudioLines size={19} aria-hidden="true" />
      </span>
      OmniPulse
    </Link>
  );
  if (path === "/")
    return (
      <>
        <header className="nav wrap public-header">
          <a className="skip" href="#main-content">
            Skip to content
          </a>
          {logo}
          <ThemeToggle />
          <button
            className="toggle public-menu-toggle"
            aria-label="Site menu"
            aria-expanded={open}
            aria-controls="public-links"
            onClick={() => setOpen(!open)}
          >
            <Menu aria-hidden="true" />
          </button>
          <nav
            id="public-links"
            className={open ? "public-links expanded" : "public-links"}
            aria-label="Resources"
          >
            <Link href="/how-to">Setup guide</Link>
            <Link href="/help">Help desk</Link>
            {user && <Link href="/dashboard">Open dashboard</Link>}
          </nav>
        </header>
        {children}
      </>
    );
  const allowed = ["/privacy", "/help", "/how-to"].includes(path);
  return (
    <div className="desk">
      <a className="skip" href="#main-content">
        Skip to content
      </a>
      <header className={open ? "workspace-nav expanded" : "workspace-nav"}>
        <div className="workspace-top">
          {logo}
          <ThemeToggle />
          <button
            className="toggle"
            aria-label="Workspace menu"
            aria-controls="workspace-links"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Menu />
          </button>
        </div>
        <nav id="workspace-links" aria-label="Workspace">
          <Link className="action btn btn--primary" href="/scheduler#compose">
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
        <div className="workspace-user">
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
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {error && <p role="alert">{error}</p>}
        {user || allowed ? (
          <div className="workspace-page" key={path}>
            {children}
          </div>
        ) : auth ? (
          <section className="panel">
            <h1>Sign in to your studio</h1>
            <a className="action" href="/api/auth/google">
              Continue with Google
            </a>
          </section>
        ) : (
          !error && (
            <div
              className="panel queue-loading"
              role="status"
              aria-label="Opening studio"
            >
              <span />
              <span />
              <span />
            </div>
          )
        )}
      </main>
    </div>
  );
}
