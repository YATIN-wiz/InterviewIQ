import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { cn } from "@/lib/utils";
import {
  BriefcaseBusiness,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Mic,
  Settings,
  UserRound,
  FileText,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "./ui/button";
import { LoadingBlock, Waveform } from "./SignalBits";

const NAV = [
  { path: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { path: "/profile", label: "Profile", icon: UserRound },
  { path: "/resumes", label: "Resumes", icon: FileText },
  { path: "/projects", label: "Projects & sources", icon: FolderGit2 },
  { path: "/jobs", label: "Target roles", icon: BriefcaseBusiness },
  { path: "/history", label: "History", icon: History },
  { path: "/settings", label: "Data & consent", icon: Settings },
];

function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 px-1">
      <span className="relative flex h-8 w-8 items-center justify-center rounded-[6px] border border-[color:var(--signal)]/40 bg-[color:var(--signal)]/[0.07]">
        <span className="flex items-end gap-[2px]">
          {[6, 12, 8, 16, 10].map((h, i) => (
            <span key={i} className="w-[2px] rounded-full bg-[color:var(--signal)]" style={{ height: h }} />
          ))}
        </span>
      </span>
      <span className="leading-none">
        <span className="block font-mono text-[13px] font-semibold tracking-[0.16em] text-white">INTERVIEWIQ</span>
        <span className="label-mono mt-1 block !text-[9px] tracking-[0.2em]">VOICE ASSESSMENT</span>
      </span>
    </Link>
  );
}

export function AppShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { user, loading, logout } = useAuth();
  const [location] = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="w-64">
          <Waveform bars={24} className="mb-4 justify-center" />
          <LoadingBlock label="Connecting" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="panel corner-ticks w-full max-w-md p-8">
          <Brand />
          <h1 className="mt-8 text-xl font-semibold text-white">Sign in to run an interview</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Your profile, resumes, transcripts and reports are private to your account. Sign in to continue where you left off.
          </p>
          <Button className="mt-6 w-full font-mono text-xs uppercase tracking-[0.14em]" onClick={() => startLogin()}>
            Continue with Manus
          </Button>
          <Link href="/" className="mt-4 block text-center text-xs text-muted-foreground hover:text-white">
            Back to overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:flex">
      {/* Left console rail */}
      <aside className="sticky top-0 z-30 border-b border-white/[0.06] bg-[color:var(--surface-0)]/90 backdrop-blur lg:h-screen lg:w-[236px] lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-4 lg:block lg:px-5 lg:py-6">
          <Brand />
          <button
            className="rounded-md p-2 text-muted-foreground hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => logout()}
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden px-5 lg:block">
          <div className="signal-rule mb-5" />
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 scroll-thin lg:flex-col lg:gap-0.5 lg:px-3 lg:pb-0">
          {NAV.map((item, index) => {
            const active = location === item.path || location.startsWith(`${item.path}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.path}
                href={item.path}
                className={cn(
                  "group flex shrink-0 items-center gap-2.5 rounded-[5px] px-3 py-2 text-[13px] transition-colors",
                  active
                    ? "bg-[color:var(--signal)]/[0.08] text-white"
                    : "text-muted-foreground hover:bg-white/[0.04] hover:text-white"
                )}
              >
                <span
                  className={cn(
                    "hidden font-mono text-[9.5px] tabular-nums lg:inline",
                    active ? "text-[color:var(--signal)]" : "text-white/25"
                  )}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <Icon className={cn("h-3.5 w-3.5", active ? "text-[color:var(--signal)]" : "text-white/40")} />
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 hidden px-3 lg:block">
          <Link
            href="/interview/new"
            className="flex items-center justify-between rounded-[5px] border border-[color:var(--signal)]/25 bg-[color:var(--signal)]/[0.06] px-3 py-2.5 text-[12.5px] text-white transition-colors hover:border-[color:var(--signal)]/50 hover:bg-[color:var(--signal)]/[0.1]"
          >
            <span className="flex items-center gap-2">
              <Mic className="h-3.5 w-3.5 text-[color:var(--signal)]" />
              New interview
            </span>
            <span className="font-mono text-[10px] text-[color:var(--signal)]">↗</span>
          </Link>
        </div>

        <div className="mt-auto hidden px-5 py-5 lg:absolute lg:bottom-0 lg:block lg:w-full">
          <div className="border-t border-white/[0.06] pt-4">
            <div className="label-mono mb-1 !text-[9px]">Candidate</div>
            <div className="truncate text-[13px] text-white">{user.name || "Signed in"}</div>
            <button
              onClick={() => logout()}
              className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-white"
            >
              <LogOut className="h-3 w-3" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className={cn("mx-auto px-4 py-6 sm:px-6 lg:px-10 lg:py-9", wide ? "max-w-[1400px]" : "max-w-[1180px]")}>
          {children}
        </div>
      </main>
    </div>
  );
}
