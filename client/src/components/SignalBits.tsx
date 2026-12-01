import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

const STATUS_MAP: Record<string, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "text-muted-foreground border-white/10" },
  preparing: { label: "Preparing", tone: "text-[color:var(--amber)] border-[color:var(--amber)]/30" },
  ready: { label: "Ready", tone: "text-[color:var(--signal)] border-[color:var(--signal)]/30" },
  live: { label: "Live", tone: "text-[color:var(--danger)] border-[color:var(--danger)]/40" },
  paused: { label: "Paused", tone: "text-[color:var(--amber)] border-[color:var(--amber)]/30" },
  completed: { label: "Completed", tone: "text-[color:var(--ok)] border-[color:var(--ok)]/30" },
  abandoned: { label: "Abandoned", tone: "text-muted-foreground border-white/10" },
  failed: { label: "Failed", tone: "text-[color:var(--danger)] border-[color:var(--danger)]/30" },
  queued: { label: "Queued", tone: "text-muted-foreground border-white/10" },
  processing: { label: "Processing", tone: "text-[color:var(--amber)] border-[color:var(--amber)]/30" },
  generating: { label: "Generating", tone: "text-[color:var(--amber)] border-[color:var(--amber)]/30" },
  succeeded: { label: "Ready", tone: "text-[color:var(--ok)] border-[color:var(--ok)]/30" },
  unreviewed: { label: "Needs review", tone: "text-[color:var(--amber)] border-[color:var(--amber)]/30" },
  confirmed: { label: "Confirmed", tone: "text-[color:var(--ok)] border-[color:var(--ok)]/30" },
  corrected: { label: "Corrected", tone: "text-[color:var(--signal)] border-[color:var(--signal)]/30" },
  rejected: { label: "Rejected", tone: "text-muted-foreground border-white/10 line-through" },
  archived: { label: "Archived", tone: "text-muted-foreground border-white/10" },
  active: { label: "Active", tone: "text-[color:var(--ok)] border-[color:var(--ok)]/30" },
  revoked: { label: "Revoked", tone: "text-[color:var(--danger)] border-[color:var(--danger)]/30" },
  unavailable: { label: "Unavailable", tone: "text-muted-foreground border-white/10" },
  present: { label: "Evidence found", tone: "text-[color:var(--ok)] border-[color:var(--ok)]/30" },
  partial: { label: "Partial evidence", tone: "text-[color:var(--amber)] border-[color:var(--amber)]/30" },
  unknown: { label: "No evidence", tone: "text-muted-foreground border-white/10" },
  complete: { label: "Complete", tone: "text-[color:var(--ok)] border-[color:var(--ok)]/30" },
};

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const entry = STATUS_MAP[status] ?? { label: status, tone: "text-muted-foreground border-white/10" };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]",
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
    <div className="mb-7 flex flex-col gap-4 border-b border-white/5 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="label-mono mb-2 flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[color:var(--signal)]" />
          {eyebrow}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatBlock({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="panel px-4 py-3.5">
      <div className="label-mono">{label}</div>
      <div className="code mt-1.5 text-xl text-white">{value}</div>
      {hint && <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function Meter({ value, max = 5, className }: { value: number | null; max?: number; className?: string }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(1, value / max));
  const color = value == null ? "bg-white/10" : value >= 4 ? "bg-[color:var(--ok)]" : value >= 3 ? "bg-[color:var(--signal)]" : "bg-[color:var(--amber)]";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]", className)}>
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
    <div className="panel corner-ticks flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {icon && <div className="mb-1 text-[color:var(--signal)]/70">{icon}</div>}
      <div className="text-base font-medium text-white">{title}</div>
      <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin text-[color:var(--signal)]" />
      {label}…
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-[color:var(--danger)]/30 bg-[color:var(--danger)]/[0.06] px-3 py-2 text-sm text-[color:var(--danger)]">
      {children}
    </div>
  );
}

/** Static decorative waveform used in headers and empty states. */
export function Waveform({ bars = 32, className, tone = "signal" }: { bars?: number; className?: string; tone?: "signal" | "muted" }) {
  return (
    <div className={cn("flex h-8 items-center gap-[3px]", className)} aria-hidden>
      {Array.from({ length: bars }).map((_, i) => {
        const h = 18 + Math.round(Math.sin(i * 1.7) * 9 + Math.cos(i * 0.6) * 6);
        return (
          <span
            key={i}
            className={cn("w-[2px] rounded-full", tone === "signal" ? "bg-[color:var(--signal)]/60" : "bg-white/15")}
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
