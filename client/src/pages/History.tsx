import { AppShell } from "@/components/AppShell";
import { EmptyState, ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill, formatDate, formatDuration } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { ArrowRight, ArrowUpRight, ArrowDownRight, GitCompareArrows, History as HistoryIcon, Minus, Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";

type DimensionScore = { key: string; name: string; rating: number | null; band: string; coverage: number };

const TYPE_LABEL: Record<string, string> = {
  mixed: "Mixed",
  technical: "Technical",
  behavioral: "Behavioural",
  project_deep_dive: "Project deep dive",
};

const average = (scores: DimensionScore[]) => {
  const rated = scores.filter(s => typeof s.rating === "number");
  if (!rated.length) return null;
  return rated.reduce((sum, s) => sum + (s.rating ?? 0), 0) / rated.length;
};

export default function History() {
  const utils = trpc.useUtils();
  const history = trpc.reports.history.useQuery();
  const [comparing, setComparing] = useState(false);
  const [baseId, setBaseId] = useState("");
  const [targetId, setTargetId] = useState("");

  const sessions = history.data ?? [];
  const completed = sessions.filter(s => s.reportStatus === "complete");

  const compare = trpc.reports.compare.useQuery(
    { baseSessionId: baseId, targetSessionId: targetId },
    { enabled: comparing && !!baseId && !!targetId && baseId !== targetId, retry: false }
  );

  const remove = trpc.interviews.delete.useMutation({
    onSuccess: async () => {
      toast.success("Session deleted");
      await utils.reports.history.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const stats = useMemo(() => {
    const averages = completed.map(s => average((s.dimensionScores ?? []) as DimensionScore[])).filter((v): v is number => v != null);
    return {
      total: sessions.length,
      completed: completed.length,
      answers: sessions.reduce((sum, s) => sum + Number(s.answerCount ?? 0), 0),
      mean: averages.length ? averages.reduce((a, b) => a + b, 0) / averages.length : null,
    };
  }, [sessions, completed]);

  const label = (session: (typeof sessions)[number]) =>
    `${formatDate(session.createdAt)} · ${session.jobTitle ?? "Role"}${session.companyName ? ` @ ${session.companyName}` : ""}`;

  if (history.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading your sessions" />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="History"
        title="Every practice session"
        description="Open any report, or compare two sessions on the same role. Comparisons are only offered when the job, type, duration and rubric version match."
        actions={
          <>
            <Button
              variant={comparing ? "default" : "secondary"}
              size="sm"
              className="gap-1.5"
              onClick={() => setComparing(value => !value)}
              disabled={completed.length < 2}
            >
              {comparing ? <X className="h-3.5 w-3.5" /> : <GitCompareArrows className="h-3.5 w-3.5" />}
              {comparing ? "Close comparison" : "Compare"}
            </Button>
            <Link href="/interview/new">
              <Button size="sm" className="gap-1.5">
                New session <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Sessions", String(stats.total)],
          ["With report", String(stats.completed)],
          ["Answers", String(stats.answers)],
          ["Mean rating", stats.mean != null ? stats.mean.toFixed(2) : "—"],
        ].map(([label, value]) => (
          <div key={label} className="panel px-4 py-3.5">
            <div className="label-mono">{label}</div>
            <div className="code mt-1.5 text-xl text-white">{value}</div>
          </div>
        ))}
      </div>

      {comparing && (
        <div className="panel mb-6 p-5">
          <SectionLabel className="mb-3">Compare two sessions</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-muted-foreground">Baseline</span>
              <select
                value={baseId}
                onChange={event => setBaseId(event.target.value)}
                className="w-full rounded-[5px] border border-white/10 bg-black/30 px-3 py-2 text-[12.5px] text-white outline-none focus:border-[color:var(--signal)]/40"
              >
                <option value="">Select a session…</option>
                {completed.map(session => (
                  <option key={session.id} value={session.id}>
                    {label(session)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-muted-foreground">Later session</span>
              <select
                value={targetId}
                onChange={event => setTargetId(event.target.value)}
                className="w-full rounded-[5px] border border-white/10 bg-black/30 px-3 py-2 text-[12.5px] text-white outline-none focus:border-[color:var(--signal)]/40"
              >
                <option value="">Select a session…</option>
                {completed.map(session => (
                  <option key={session.id} value={session.id}>
                    {label(session)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {baseId && targetId && baseId === targetId && (
            <p className="mt-3 text-[12px] text-muted-foreground">Pick two different sessions.</p>
          )}
          {compare.error && <div className="mt-3"><ErrorNote>{compare.error.message}</ErrorNote></div>}

          {compare.data && (
            <div className="mt-4">
              <div
                className={cn(
                  "mb-3 rounded-[5px] border px-3 py-2 text-[12px]",
                  compare.data.comparable
                    ? "border-[color:var(--ok)]/25 bg-[color:var(--ok)]/[0.05] text-[color:var(--ok)]"
                    : "border-[color:var(--amber)]/25 bg-[color:var(--amber)]/[0.05] text-[color:var(--amber)]"
                )}
              >
                {compare.data.comparable ? "Comparable sessions." : "Not directly comparable."} {compare.data.reason}
              </div>
              <div className="space-y-2">
                {compare.data.deltas.map(delta => (
                  <div key={delta.key} className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-2 last:border-0">
                    <span className="text-[12.5px] text-white/85">{delta.name}</span>
                    <span className="flex items-center gap-3 font-mono text-[11px]">
                      <span className="text-muted-foreground">{delta.base?.toFixed(1) ?? "—"}</span>
                      <span className="text-white/30">→</span>
                      <span className="text-white">{delta.target?.toFixed(1) ?? "—"}</span>
                      {delta.delta == null ? (
                        <Minus className="h-3.5 w-3.5 text-muted-foreground" />
                      ) : delta.delta > 0 ? (
                        <span className="flex items-center gap-0.5 text-[color:var(--ok)]">
                          <ArrowUpRight className="h-3.5 w-3.5" /> {delta.delta > 0 ? "+" : ""}
                          {delta.delta.toFixed(2)}
                        </span>
                      ) : delta.delta < 0 ? (
                        <span className="flex items-center gap-0.5 text-[color:var(--amber)]">
                          <ArrowDownRight className="h-3.5 w-3.5" /> {delta.delta.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">0.00</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {sessions.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-6 w-6" />}
          title="No sessions yet"
          description="Run your first mock interview and every attempt will be listed here with its report, coverage and comparable ratings."
          action={
            <Link href="/interview/new">
              <Button>Prepare an interview</Button>
            </Link>
          }
        />
      ) : (
        <div className="panel divide-y divide-white/[0.05]">
          {sessions.map(session => {
            const scores = (session.dimensionScores ?? []) as DimensionScore[];
            const avg = average(scores);
            const hasReport = session.reportStatus === "complete" && session.reportId;
            return (
              <div key={session.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] text-white">{session.jobTitle ?? "Untitled role"}</span>
                    {session.companyName && <span className="text-[12px] text-muted-foreground">· {session.companyName}</span>}
                    <StatusPill status={session.reportStatus === "complete" ? "complete" : session.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                    <span>{formatDate(session.createdAt)}</span>
                    <span>{TYPE_LABEL[session.interviewType] ?? session.interviewType}</span>
                    <span>{formatDuration(session.durationSeconds)}</span>
                    <span>{session.answerCount} answers</span>
                    {session.resumeLabel && <span className="normal-case">{session.resumeLabel}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {avg != null && (
                    <div className="flex gap-1" title="Dimension ratings">
                      {[1, 2, 3, 4, 5].map(step => (
                        <span
                          key={step}
                          className={cn(
                            "h-4 w-1 rounded-full",
                            step <= Math.round(avg) ? (avg >= 4 ? "bg-[color:var(--ok)]" : avg >= 3 ? "bg-[color:var(--signal)]" : "bg-[color:var(--amber)]") : "bg-white/[0.08]"
                          )}
                        />
                      ))}
                      <span className="code ml-1 text-[12px] text-white">{avg.toFixed(1)}</span>
                    </div>
                  )}
                  {hasReport ? (
                    <Link href={`/report/${session.id}`}>
                      <Button variant="secondary" size="sm" className="gap-1.5">
                        Report <ArrowRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  ) : (
                    <Link href={`/interview/${session.id}`}>
                      <Button variant="secondary" size="sm">
                        Open session
                      </Button>
                    </Link>
                  )}
                  <button
                    aria-label="Delete session"
                    className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-white/5 hover:text-[color:var(--danger)]"
                    onClick={() => {
                      if (window.confirm("Delete this session, its transcript and its report? This cannot be undone.")) {
                        remove.mutate({ sessionId: session.id });
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
