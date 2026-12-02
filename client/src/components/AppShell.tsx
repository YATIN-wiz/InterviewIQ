import { useAuth } from "@/_core/hooks/useAuth";
import { cn } from "@/lib/utils";
import {
  BriefcaseBusiness,
  Dumbbell,
  FileCheck2,
  FileText,
  FolderGit2,
  Globe,
  History,
  LayoutDashboard,
  Mic,
  ScanSearch,
  Settings,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { path: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { path: "/history", label: "History", icon: History },
    ],
  },
  {
    label: "Jobs & Profile",
    items: [
      { path: "/job-board", label: "Job board", icon: Globe },
      { path: "/jobs", label: "Saved roles", icon: BriefcaseBusiness },
      { path: "/resumes", label: "Resumes", icon: FileText },
      { path: "/projects", label: "Projects", icon: FolderGit2 },
      { path: "/profile", label: "Profile", icon: UserRound },
    ],
  },
  {
    label: "Prep Studio",
    items: [
      { path: "/ats", label: "ATS score", icon: FileCheck2 },
      { path: "/readiness", label: "Screening", icon: ScanSearch },
      { path: "/training", label: "Training", icon: Dumbbell },
    ],
  },
];

function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 px-1">
      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ff5a1f] text-white shadow-[0_6px_20px_-4px_rgba(255,90,31,0.6)] transition-transform group-hover:scale-105">
        <Mic className="h-4 w-4 stroke-[2.2]" />
      </span>
      <span className="text-[15px] font-bold tracking-tight text-white">InterviewIQ</span>
    </Link>
  );
}

export function AppShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { user } = useAuth();
  const [location] = useLocation();
  const allItems = NAV_GROUPS.flatMap(g => g.items);

  const renderNavLink = (item: (typeof allItems)[number], compact = false) => {
    const active = location === item.path || location.startsWith(`${item.path}/`);
    const Icon = item.icon;
    return (
      <Link
        key={item.path}
        href={item.path}
        className={cn(
          "group relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors",
          active
            ? "bg-[#ff5a1f]/14 text-white font-semibold ring-1 ring-[#ff5a1f]/35"
            : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100",
          compact && "py-1.5 text-xs"
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            active ? "text-[#ff7a45]" : "text-zinc-500 group-hover:text-zinc-200"
          )}
        />
        <span className="whitespace-nowrap">{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen lg:flex">
      <aside className="glass-rail sticky top-0 z-30 border-b border-white/[0.08] lg:flex lg:h-screen lg:w-[244px] lg:shrink-0 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-3.5 lg:px-5 lg:pt-6 lg:pb-4">
          <Brand />
          <Link
            href="/interview/new"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#ff5a1f] px-3 py-1.5 text-xs font-semibold text-white lg:hidden"
          >
            <Mic className="h-3.5 w-3.5" /> New
          </Link>
        </div>

        {/* Mobile horizontal rail */}
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 scroll-thin lg:hidden">
          {[...allItems, { path: "/settings", label: "Settings", icon: Settings }].map(item =>
            renderNavLink(item, true)
          )}
        </nav>

        {/* Desktop grouped navigation */}
        <nav className="hidden flex-1 overflow-y-auto px-3.5 py-1 scroll-thin lg:block">
          <div className="space-y-5">
            {NAV_GROUPS.map(group => (
              <div key={group.label}>
                <div className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-zinc-500">
                  {group.label}
                </div>
                <div className="space-y-0.5">{group.items.map(item => renderNavLink(item))}</div>
              </div>
            ))}
          </div>
        </nav>

        <div className="hidden space-y-2.5 border-t border-white/[0.07] p-4 lg:block">
          <Link
            href="/interview/new"
            className="flex items-center justify-center gap-2 rounded-xl bg-[#ff5a1f] px-4 py-2.5 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_10px_24px_-8px_rgba(255,90,31,0.55)] transition hover:bg-[#f04b11]"
          >
            <Mic className="h-4 w-4" />
            New interview
          </Link>
          <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#ff5a1f]/20 text-xs font-bold text-[#ff8a5c]">
              {(user?.name || "G").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold text-white">{user?.name || "Guest Candidate"}</div>
              <div className="text-[11px] text-zinc-400">Local workspace</div>
            </div>
            <Link
              href="/settings"
              aria-label="Settings"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-lg transition-colors",
                location === "/settings"
                  ? "bg-[#ff5a1f]/15 text-[#ff7a45]"
                  : "text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              )}
            >
              <Settings className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className={cn("mx-auto px-4 py-6 sm:px-8 lg:px-10 lg:py-8", wide ? "max-w-[1440px]" : "max-w-[1140px]")}>
          {children}
        </div>
      </main>
    </div>
  );
}
