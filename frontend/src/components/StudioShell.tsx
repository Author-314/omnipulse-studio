"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Radio,
  Users,
} from "lucide-react";
import { apiFetch, type AuthSessionResponse, type AuthUser } from "@/lib/api";

const PRIMARY_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, match: (p: string) => p.startsWith("/dashboard") },
  { href: "/analytics/hub_overview", label: "Insights", icon: BarChart3, match: (p: string) => p.startsWith("/analytics") },
  { href: "/scheduler", label: "Scheduler", icon: CalendarClock, match: (p: string) => p.startsWith("/scheduler") },
  { href: "/accounts", label: "Accounts", icon: Users, match: (p: string) => p.startsWith("/accounts") },
];

export function StudioShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const isStandalonePage = pathname === "/" || pathname.startsWith("/how-to");

  useEffect(() => {
    if (isStandalonePage) return;
    let active = true;
    apiFetch<AuthSessionResponse>("/api/auth/me")
      .then((res) => {
        if (active) {
          setUser(res.user);
          setAvatarFailed(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isStandalonePage]);

  if (isStandalonePage) {
    return <>{children}</>;
  }

  const displayName = user?.name || "OmniPulse Creator";
  const displaySub = user?.email || "Not signed in";
  const avatarUrl = !avatarFailed ? user?.picture : undefined;
  const initials = displayName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col">
      <header className="fixed top-0 inset-x-0 z-40 h-14 bg-[#09090b]/95 backdrop-blur-md border-b border-[#27272a] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarExpanded((v) => !v)}
            aria-label="Toggle navigation menu"
            title="Toggle navigation menu"
            className="p-2 rounded-md hover:bg-[#18181b] text-[#a1a1aa] hover:text-[#fafafa] transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
          <Link href="/dashboard" className="flex items-center gap-2.5 font-medium tracking-tight">
            <span className="h-6 w-6 rounded-md bg-[#fafafa] flex items-center justify-center">
              <Radio className="w-3.5 h-3.5 text-[#09090b]" />
            </span>
            <span className="text-sm font-semibold text-[#fafafa]">OmniPulse</span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/scheduler"
            className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            New drop
          </Link>

          <Link
            href="/accounts"
            title={`${displayName} (${displaySub})`}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-md bg-[#111113] border border-[#27272a] hover:bg-[#18181b] hover:border-[#3f3f46] transition-colors"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-5 w-5 rounded-full object-cover"
              />
            ) : (
              <span className="h-5 w-5 rounded-full bg-[#18181b] border border-[#3f3f46] text-[10px] font-medium flex items-center justify-center text-[#fafafa]">
                {initials}
              </span>
            )}
            <span className="hidden sm:inline text-xs font-medium text-[#d4d4d8] max-w-[130px] truncate">
              {displayName}
            </span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-md hover:bg-[#18181b] text-[#a1a1aa] hover:text-[#fafafa] transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex flex-1 pt-14">
        <aside
          className={`fixed left-0 top-14 bottom-0 z-30 bg-[#111113] border-r border-[#27272a] flex flex-col transition-all duration-150 ${
            sidebarExpanded ? "w-[64px] xl:w-52" : "w-[64px]"
          }`}
        >
          <div className="p-2.5 overflow-y-auto space-y-4 flex-1">
            <nav aria-label="Primary navigation" className="space-y-0.5 pt-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#18181b] text-[#fafafa] border border-[#27272a]"
                        : "text-[#a1a1aa] hover:text-[#fafafa] hover:bg-[#18181b]/60 border border-transparent"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-[#fafafa]" : "text-[#71717a]"
                      }`}
                    />
                    {sidebarExpanded && <span className="hidden xl:inline truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          {sidebarExpanded && (
            <div className="hidden xl:flex items-center gap-2.5 px-3 py-3 border-t border-[#27272a]">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-7 w-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <div className="h-7 w-7 rounded-full bg-[#18181b] border border-[#3f3f46] flex items-center justify-center font-medium text-[#fafafa] text-xs shrink-0">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#fafafa] truncate">{displayName}</div>
                <div className="text-[11px] text-[#71717a] truncate">{displaySub}</div>
              </div>
            </div>
          )}
        </aside>

        <div
          className={`flex-1 flex min-w-0 transition-all duration-150 ${
            sidebarExpanded ? "pl-[64px] xl:pl-52" : "pl-[64px]"
          }`}
        >
          <main className="flex-1 min-w-0 p-5 md:p-8 max-w-[1280px] mx-auto w-full">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
