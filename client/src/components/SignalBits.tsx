import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

const STATUS_MAP: Record<string, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "bg-zinc-500/10 text-zinc-400 border-white/10" },
  preparing: { label: "Preparing", tone: "bg-amber-500/15 text-amber-300 border-amber-400/30" },
  ready: { label: "Ready", tone: "bg-orange-500/15 text-orange-300 border-orange-400/30" },
  live: { label: "Live", tone: "bg-rose-500/15 text-rose-300 border-rose-400/35" },
  paused: { label: "Paused", tone: "bg-amber-500/15 text-amber-300 border-amber-400/30" },
  completed: { label: "Completed", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
  abandoned: { label: "Abandoned", tone: "bg-zinc-500/10 text-zinc-400 border-white/10" },
  failed: { label: "Failed", tone: "bg-rose-500/15 text-rose-300 border-rose-400/35" },
  queued: { label: "Queued", tone: "bg-zinc-500/10 text-zinc-400 border-white/10" },
  processing: { label: "Processing", tone: "bg-amber-500/15 text-amber-300 border-amber-400/30" },
  generating: { label: "Generating", tone: "bg-amber-500/15 text-amber-300 border-amber-400/30" },
  succeeded: { label: "Ready", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
  unreviewed: { label: "Needs review", tone: "bg-amber-500/15 text-amber-300 border-amber-400/30" },
  confirmed: { label: "Confirmed", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
  corrected: { label: "Corrected", tone: "bg-orange-500/15 text-orange-300 border-orange-400/30" },
  rejected: { label: "Rejected", tone: "bg-zinc-500/10 text-zinc-500 border-white/10 line-through" },
  archived: { label: "Archived", tone: "bg-zinc-500/10 text-zinc-400 border-white/10" },
  active: { label: "Active", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
  revoked: { label: "Revoked", tone: "bg-rose-500/15 text-rose-300 border-rose-400/35" },
  unavailable: { label: "Unavailable", tone: "bg-zinc-500/10 text-zinc-400 border-white/10" },
  present: { label: "Evidence found", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
  partial: { label: "Partial evidence", tone: "bg-amber-500/15 text-amber-300 border-amber-400/30" },
  unknown: { label: "No evidence", tone: "bg-zinc-500/10 text-zinc-400 border-white/10" },
  complete: { label: "Complete", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30" },
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const entry = STATUS_MAP[status] ?? {
    label: status,
    tone: "bg-white/[0.06] text-zinc-300 border-white/10",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        entry.tone,
        className
      )}
    >
      {status === "live" && <span className="rec-dot !h-1.5 !w-1.5" />}
      {entry.label}
    </span>
  );
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("label-mono", className)}>{children}</div>;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="mb-1 text-xs font-bold tracking-wide text-[#ff7a45]">{eyebrow}</div>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-zinc-400">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}

export function StatBlock({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="panel glass-interactive px-4 py-3.5">
      <div className="label-mono">{label}</div>
      <div className="code mt-1.5 text-xl font-bold text-white">{value}</div>
      {hint && <div className="mt-1 text-[11px] text-zinc-400">{hint}</div>}
    </div>
  );
}

export function ReadinessRing({
  score,
  label = "Readiness",
  size = 96,
}: {
  score: number;
  label?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  const color = clamped >= 75 ? "#10b981" : clamped >= 50 ? "#ff5a1f" : "#f59e0b";

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 drop-shadow-[0_0_12px_rgba(255,90,31,0.22)]">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="code text-lg font-bold leading-none text-white">{clamped}%</span>
        <span className="mt-1 text-[10px] font-medium text-zinc-400">{label}</span>
      </div>
    </div>
  );
}

export function Meter({ value, max = 5, className }: { value: number | null; max?: number; className?: string }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  const color =
    value == null
      ? "bg-white/10"
      : value >= 4
        ? "bg-emerald-500"
        : value >= 3
          ? "bg-[#ff5a1f]"
          : "bg-amber-400";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]", className)}>
      <div className={cn("h-full rounded-full transition-all duration-700", color)} style={{ width: `${pct * 100}%` }} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {icon && (
        <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ff5a1f]/15 text-[#ff7a45]">
          {icon}
        </div>
      )}
      <div className="text-base font-bold text-white">{title}</div>
      <p className="max-w-md text-sm text-zinc-400">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-zinc-400">
      <Loader2 className="h-4 w-4 animate-spin text-[#ff5a1f]" />
      {label}…
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-sm font-medium text-rose-300">
      {children}
    </div>
  );
}

export function Waveform({
  bars = 32,
  className,
  tone = "signal",
}: {
  bars?: number;
  className?: string;
  tone?: "signal" | "muted";
}) {
  return (
    <div className={cn("flex h-8 items-center gap-[3px]", className)} aria-hidden>
      {Array.from({ length: bars }).map((_, i) => {
        const h = 18 + Math.round(Math.sin(i * 1.7) * 9 + Math.cos(i * 0.6) * 6);
        return (
          <span
            key={i}
            className={cn("w-[2px] rounded-full", tone === "signal" ? "bg-[#ff5a1f]/75" : "bg-white/15")}
            style={{ height: `${Math.max(8, h)}%` }}
          />
        );
      })}
    </div>
  );
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
