"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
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
  { href: "/how-to", label: "API Guide", icon: BookOpen, match: (p: string) => p.startsWith("/how-to") },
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
    <div className="min-h-screen bg-[#06070a] text-white flex flex-col">
      <div className="fixed top-0 inset-x-0 z-50 h-[2px] bg-gradient-to-r from-[#7c6df6] via-[#38bdf8] to-[#fb7185]" />

      <header className="fixed top-[2px] inset-x-0 z-40 h-14 bg-[#06070a]/85 backdrop-blur-xl border-b border-white/[0.08] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarExpanded((v) => !v)}
            aria-label="Toggle navigation menu"
            title="Toggle navigation menu"
            className="p-2 rounded-full hover:bg-white/[0.08] text-slate-300 hover:text-white transition"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link href="/dashboard" className="flex items-center gap-2.5 font-semibold tracking-tight group">
            <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-[#7c6df6] via-[#6366f1] to-[#38bdf8] flex items-center justify-center shadow-md shadow-[#7c6df6]/30 group-hover:brightness-110 transition">
              <Radio className="w-4 h-4 text-white" />
            </span>
            <span className="font-display text-[15px] font-bold text-white">OmniPulse Studio</span>
          </Link>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/scheduler"
            className="btn-aurora inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            New Drop
          </Link>

          <Link
            href="/accounts"
            title={`${displayName} (${displaySub})`}
            className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-white/[0.04] border border-white/10 hover:bg-white/[0.08] transition"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-6 w-6 rounded-full object-cover ring-1 ring-white/20"
              />
            ) : (
              <span className="h-6 w-6 rounded-full bg-gradient-to-br from-[#7c6df6] via-[#38bdf8] to-[#fb7185] text-[11px] font-bold flex items-center justify-center text-white">
                {initials}
              </span>
            )}
            <span className="hidden sm:inline text-xs font-medium text-slate-200 max-w-[130px] truncate">
              {displayName}
            </span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-full hover:bg-white/[0.08] text-slate-400 hover:text-white transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex flex-1 pt-14">
        <aside
          className={`fixed left-0 top-14 bottom-0 z-30 bg-[#06070a] border-r border-white/[0.08] flex flex-col transition-all duration-150 ${
            sidebarExpanded ? "w-[72px] xl:w-56" : "w-[72px]"
          }`}
        >
          <div className="p-3 overflow-y-auto space-y-5 flex-1">
            <div className="flex flex-col items-center pt-2 pb-1">
              <div
                className={`rounded-full p-[2px] bg-gradient-to-br from-[#7c6df6] via-[#38bdf8] to-[#fb7185] transition-all ${
                  sidebarExpanded ? "h-10 w-10 xl:h-16 xl:w-16" : "h-10 w-10"
                }`}
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full rounded-full object-cover bg-[#0d1017]"
                  />
                ) : (
                  <div className="h-full w-full rounded-full bg-[#0d1017] flex items-center justify-center font-bold text-white text-sm xl:text-lg">
                    {initials}
                  </div>
                )}
              </div>
              {sidebarExpanded && (
                <div className="hidden xl:block text-center mt-2.5">
                  <div className="text-xs font-semibold text-white truncate max-w-[180px]">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                    {displaySub}
                  </div>
                </div>
              )}
            </div>

            <nav aria-label="Primary navigation" className="space-y-1">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = item.match(pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={item.label}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      active
                        ? "bg-gradient-to-r from-[#7c6df6]/20 via-[#6366f1]/12 to-transparent text-white border border-[#7c6df6]/30"
                        : "text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent"
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        active ? "text-[#c4b5fd]" : "text-slate-400"
                      }`}
                    />
                    {sidebarExpanded && <span className="hidden xl:inline truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <div
          className={`flex-1 flex min-w-0 transition-all duration-150 ${
            sidebarExpanded ? "pl-[72px] xl:pl-56" : "pl-[72px]"
          }`}
        >
          <main className="flex-1 min-w-0 p-5 md:p-8 max-w-[1400px] mx-auto w-full">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
