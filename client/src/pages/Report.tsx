import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill, formatDate, formatDuration } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  Gauge,
  Lightbulb,
  Loader2,
  MessageSquareQuote,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useRoute } from "wouter";

type EvalDimension = {
  key: string;
  name: string;
  rating: number | null;
  rationale: string;
  evidenceQuote: string | null;
  scope?: "answer" | "interview";
};

type Turn = {
  id: string;
  turnIndex: number;
  speaker: string;
  turnType: string;
  text: string;
  answerDurationMs?: number | null;
  transcriptionConfidence?: string | number | null;
  metadataJson?: Record<string, unknown> | null;
  evaluation?: {
    dimensionResults: EvalDimension[];
    answerSummary: string | null;
    conceptsDemonstrated: string[] | null;
    conceptsMissing: string[] | null;
    uncertaintyFlags: string[] | null;
    nextActionType: string | null;
  } | null;
};

const CATEGORY_META: Record<string, { label: string; icon: typeof Sparkles; tone: string }> = {
  strength: { label: "Strengths", icon: TrendingUp, tone: "text-[color:var(--ok)]" },
  gap: { label: "Gaps", icon: TrendingDown, tone: "text-[color:var(--amber)]" },
  recommendation: { label: "Practice plan", icon: Lightbulb, tone: "text-[color:var(--signal)]" },
  limitation: { label: "Limitations", icon: CircleAlert, tone: "text-muted-foreground" },
};

const bandTone = (band: string) =>
  band === "strong" || band === "solid" ? "text-[color:var(--ok)]" : band === "developing" ? "text-[color:var(--signal)]" : band === "needs work" ? "text-[color:var(--amber)]" : "text-muted-foreground";

export default function Report() {
  const [, params] = useRoute("/report/:id");
  const sessionId = params?.id ?? "";
  const [highlight, setHighlight] = useState<string | null>(null);
  const [showAllTurns, setShowAllTurns] = useState(false);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  const query = trpc.reports.get.useQuery(
    { sessionId },
    {
      enabled: !!sessionId,
      refetchInterval: query => (!query.state.data?.report || query.state.data.report.status !== "complete" ? 2500 : false),
    }
  );

  const retry = trpc.interviews.retryReport.useMutation({
    onSuccess: () => query.refetch(),
  });

  const data = query.data;
  const report = data?.report ?? null;
  const turns = useMemo<Turn[]>(() => (data?.turns ?? []) as Turn[], [data?.turns]);

  useEffect(() => {
    if (!highlight) return;
    document.getElementById(`turn-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = window.setTimeout(() => setHighlight(null), 2600);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  const jumpToTurn = (turnId: string) => {
    setShowAllTurns(true);
    window.setTimeout(() => setHighlight(turnId), 60);
  };

  if (query.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading the report" />
      </AppShell>
    );
  }

  if (query.error || !data) {
    return (
      <AppShell>
        <PageHeader eyebrow="Report" title="Report unavailable" />
        <ErrorNote>{query.error?.message ?? "This report could not be found."}</ErrorNote>
      </AppShell>
    );
  }

  const session = data.session;
  const job = data.job;
  const turnIndexById = new Map(turns.map(t => [t.id, t.turnIndex]));
  const dimensions = (report?.dimensionScores ?? []) as Array<{
    key: string;
    name: string;
    rating: number | null;
    band: string;
    coverage: number;
    confidence?: number;
    rationale: string;
    evidenceTurnIds: string[];
  }>;
  const metrics = (report?.deliveryMetrics ?? {}) as Record<string, number | string | null>;
  const coverage = (report?.coverageJson ?? null) as {
    competencies?: Array<{ name: string; priority: number; covered: boolean; askedCount: number; evidenceStatus: string }>;
    coveredCount?: number;
    totalCount?: number;
    missedObjectives?: string[];
  } | null;
  const findings = report?.findings ?? [];
  const candidateTurns = turns.filter(t => t.speaker === "candidate");
  const visibleTurns = showAllTurns ? turns : turns.slice(-10);

  return (
    <AppShell>
      <PageHeader
        eyebrow={`Report · ${formatDate(session.createdAt)}`}
        title={job ? `${job.jobTitle} · ${job.companyName}` : "Interview report"}
        description={`${session.interviewType.replace(/_/g, " ")} · ${Math.round(session.durationSeconds / 60)} minute session · ${candidateTurns.length} answers${data.resumeLabel ? ` · resume ${data.resumeLabel}` : ""}`}
        actions={
          <>
            <StatusPill status={report?.status === "complete" ? "complete" : (report?.status ?? "queued")} />
            <Link href="/history">
              <Button variant="secondary" size="sm">History</Button>
            </Link>
            <Link href="/interview/new">
              <Button size="sm" className="gap-1.5">
                New session <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </>
        }
      />

      {(!report || report.status === "generating") && (
        <div className="panel mb-6 flex items-start gap-3 p-6">
          <Loader2 className="mt-0.5 h-4 w-4 animate-spin text-[color:var(--signal)]" />
          <div>
            <div className="text-[14px] text-white">Scoring your answers against the rubric</div>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              The evaluator is reading the full transcript and linking every finding to a turn. This page refreshes automatically.
            </p>
          </div>
        </div>
      )}

      {report?.status === "failed" && (
        <div className="panel mb-6 space-y-3 p-6">
          <ErrorNote>{report.generationError ?? "The report could not be generated."}</ErrorNote>
          <Button onClick={() => retry.mutate({ sessionId })} disabled={retry.isPending} className="gap-2">
            {retry.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
            {retry.isPending ? "Regenerating…" : "Regenerate report"}
          </Button>
        </div>
      )}

      {report?.status === "complete" && (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <section className="panel corner-ticks p-6">
              <SectionLabel className="mb-3">Overall assessment</SectionLabel>
              <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-white/90">{report.overallSummary}</p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/5 pt-4 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
                <span>Rubric {data.rubricVersion}</span>
                <span>Evaluator {report.evaluatorVersion ?? "—"}</span>
                <span>Report v{report.reportVersion}</span>
              </div>
            </section>

            <section className="panel p-6">
              <div className="mb-4 flex items-center justify-between">
                <SectionLabel>Dimensions</SectionLabel>
                <span className="font-mono text-[10px] text-muted-foreground">1–5 scale · coverage shown per dimension</span>
              </div>
              <div className="space-y-5">
                {dimensions.map(dimension => (
                  <div key={dimension.key}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-[13.5px] text-white">{dimension.name}</span>
                      <span className="flex items-baseline gap-2">
                        <span className={cn("code text-[15px]", bandTone(dimension.band))}>
                          {dimension.rating == null ? "—" : dimension.rating.toFixed(1)}
                        </span>
                        <span className={cn("font-mono text-[10px] uppercase tracking-[0.12em]", bandTone(dimension.band))}>
                          {dimension.band}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 flex gap-0.5">
                      {[1, 2, 3, 4, 5].map(step => (
                        <span
                          key={step}
                          className={cn(
                            "h-1.5 flex-1 rounded-full",
                            dimension.rating != null && step <= Math.round(dimension.rating)
                              ? dimension.rating >= 4
                                ? "bg-[color:var(--ok)]"
                                : dimension.rating >= 3
                                  ? "bg-[color:var(--signal)]"
                                  : "bg-[color:var(--amber)]"
                              : "bg-white/[0.07]"
                          )}
                        />
                      ))}
                    </div>
                    <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">{dimension.rationale || "No rationale recorded."}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
                      <span>coverage {Math.round(dimension.coverage * 100)}%</span>
                      {dimension.confidence != null && <span>confidence {Math.round(dimension.confidence * 100)}%</span>}
                      {dimension.evidenceTurnIds.slice(0, 6).map(turnId => (
                        <button
                          key={turnId}
                          onClick={() => jumpToTurn(turnId)}
                          className="rounded border border-white/10 px-1.5 py-0.5 text-[color:var(--signal)] hover:border-[color:var(--signal)]/40"
                        >
                          #{turnIndexById.get(turnId) ?? "?"}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 text-[11px] leading-relaxed text-muted-foreground">
                A missing rating means the dimension was not assessed, which is different from a weak result. Confidence reflects how many
                answers carried evidence for that dimension.
              </p>
            </section>

            <section className="space-y-5">
              {(["strength", "gap", "recommendation", "limitation"] as const).map(category => {
                const items = findings.filter(f => f.category === category);
                if (items.length === 0) return null;
                const meta = CATEGORY_META[category];
                const Icon = meta.icon;
                return (
                  <div key={category} className="panel p-6">
                    <div className={cn("mb-3 flex items-center gap-2", meta.tone)}>
                      <Icon className="h-4 w-4" />
                      <SectionLabel className="!text-current">{meta.label}</SectionLabel>
                      <span className="font-mono text-[10px] text-muted-foreground">{items.length}</span>
                    </div>
                    <ul className="space-y-3">
                      {items.map(finding => (
                        <li key={finding.id} className="rounded-[5px] border border-white/[0.07] p-3.5">
                          <div className="text-[13px] font-medium text-white">{finding.title}</div>
                          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{finding.detail}</p>
                          {finding.practiceAction && (
                            <p className="mt-2 flex gap-1.5 text-[12px] leading-relaxed text-[color:var(--signal)]/90">
                              <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {finding.practiceAction}
                            </p>
                          )}
                          {(finding.supportingTurnIds ?? []).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {(finding.supportingTurnIds ?? []).map(turnId => (
                                <button
                                  key={turnId}
                                  onClick={() => jumpToTurn(turnId)}
                                  className="font-mono text-[10px] text-[color:var(--signal)] hover:underline"
                                >
                                  evidence #{turnIndexById.get(turnId) ?? "?"}
                                </button>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>

            <section className="panel p-6">
              <div className="mb-3 flex items-center justify-between">
                <SectionLabel>Transcript with per-answer feedback</SectionLabel>
                {turns.length > 10 && (
                  <button onClick={() => setShowAllTurns(value => !value)} className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-white">
                    {showAllTurns ? "Show latest" : `Show all ${turns.length} turns`}
                  </button>
                )}
              </div>
              <div ref={transcriptRef} className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
                {visibleTurns.map(turn => {
                  const isInterviewer = turn.speaker === "interviewer";
                  const answerRubric = (turn.evaluation?.dimensionResults ?? []).filter(d => d.scope === "answer");
                  const quote = answerRubric.find(d => d.evidenceQuote)?.evidenceQuote ?? null;
                  const action = (turn.metadataJson?.actionType as string | undefined) ?? null;
                  return (
                    <div
                      key={turn.id}
                      id={`turn-${turn.id}`}
                      className={cn(
                        "rounded-[6px] border p-3.5 transition-colors",
                        highlight === turn.id
                          ? "border-[color:var(--signal)]/50 bg-[color:var(--signal)]/[0.07]"
                          : "border-white/[0.07] bg-white/[0.015]"
                      )}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span className={cn("label-mono", isInterviewer ? "text-[color:var(--signal)]" : "text-white/70")}>
                          {isInterviewer ? "Interviewer" : "Candidate"} · #{turn.turnIndex}
                        </span>
                        {isInterviewer && turn.turnType !== "question" && (
                          <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground">
                            {turn.turnType.replace(/_/g, " ")}
                          </span>
                        )}
                        {isInterviewer && action && (
                          <span className="rounded border border-white/10 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[color:var(--signal)]/80">
                            {action.replace(/_/g, " ")}
                          </span>
                        )}
                        {!isInterviewer && turn.answerDurationMs ? (
                          <span className="font-mono text-[10px] text-muted-foreground">{formatDuration(Math.round(turn.answerDurationMs / 1000))}</span>
                        ) : null}
                      </div>
                      <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-white/90">{turn.text}</p>

                      {!isInterviewer && turn.evaluation && (
                        <div className="mt-3 border-t border-white/5 pt-3">
                          {turn.evaluation.answerSummary && (
                            <p className="text-[11.5px] leading-relaxed text-muted-foreground">{turn.evaluation.answerSummary}</p>
                          )}
                          {answerRubric.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {answerRubric.map(dim => (
                                <span
                                  key={dim.key}
                                  className={cn(
                                    "rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em]",
                                    dim.rating == null
                                      ? "border-white/10 text-muted-foreground"
                                      : dim.rating >= 4
                                        ? "border-[color:var(--ok)]/30 text-[color:var(--ok)]"
                                        : dim.rating >= 3
                                          ? "border-[color:var(--signal)]/30 text-[color:var(--signal)]"
                                          : "border-[color:var(--amber)]/30 text-[color:var(--amber)]"
                                  )}
                                  title={dim.rationale}
                                >
                                  {dim.name.split(" ")[0]} {dim.rating ?? "–"}
                                </span>
                              ))}
                            </div>
                          )}
                          {quote && (
                            <p className="mt-2 flex gap-1.5 text-[11px] italic leading-relaxed text-white/50">
                              <MessageSquareQuote className="mt-0.5 h-3 w-3 shrink-0" /> “{quote}”
                            </p>
                          )}
                          {((turn.evaluation.conceptsMissing ?? []).length > 0 ||
                            (turn.evaluation.uncertaintyFlags ?? []).length > 0) && (
                            <div className="mt-2 space-y-1 text-[11px] leading-relaxed">
                              {(turn.evaluation.conceptsMissing ?? []).length > 0 && (
                                <p className="text-muted-foreground">
                                  <span className="text-white/60">Not evidenced:</span> {(turn.evaluation.conceptsMissing ?? []).join(", ")}
                                </p>
                              )}
                              {(turn.evaluation.uncertaintyFlags ?? []).length > 0 && (
                                <p className="text-[color:var(--amber)]/80">
                                  <span className="opacity-80">Uncertainty:</span> {(turn.evaluation.uncertaintyFlags ?? []).join("; ")}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="space-y-4">
            <div className="panel p-5">
              <div className="mb-3 flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[color:var(--signal)]" />
                <SectionLabel>Delivery metrics</SectionLabel>
              </div>
              <dl className="space-y-2 text-[12px]">
                {[
                  ["Answers", metrics.answers ?? "—"],
                  ["Words per minute", metrics.wordsPerMinute ?? "—"],
                  ["Filler words / min", metrics.fillerRatePerMinute ?? metrics.fillerRatePer100Words ?? "—"],
                  ["Average answer", metrics.averageAnswerSeconds != null ? `${metrics.averageAnswerSeconds}s` : "—"],
                  ["Longest answer", metrics.longestAnswerWords != null ? `${metrics.longestAnswerWords} words` : "—"],
                  ["Transcript confidence", metrics.transcriptionConfidence != null ? `${Math.round(Number(metrics.transcriptionConfidence) * 100)}%` : "—"],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between gap-3 border-b border-white/[0.05] pb-2 last:border-0 last:pb-0">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="code text-white">{String(value)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[10.5px] leading-relaxed text-muted-foreground">{metrics.note ?? "Delivery metrics never affect content ratings."}</p>
            </div>

            {coverage && (
              <div className="panel p-5">
                <div className="mb-2 flex items-center justify-between">
                  <SectionLabel>Coverage</SectionLabel>
                  <span className="code text-[11px] text-muted-foreground">
                    {coverage.coveredCount ?? 0}/{coverage.totalCount ?? 0}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {(coverage.competencies ?? []).map(competency => (
                    <li key={competency.name} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className={competency.covered ? "text-white/80" : "text-muted-foreground"}>
                        {competency.covered ? "●" : "○"} {competency.name}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">{competency.askedCount} asked</span>
                    </li>
                  ))}
                </ul>
                {(coverage.missedObjectives ?? []).length > 0 && (
                  <p className="mt-3 text-[10.5px] leading-relaxed text-[color:var(--amber)]/80">
                    Not covered in this session: {(coverage.missedObjectives ?? []).join(", ")}. These were not assessed — schedule a longer
                    session to cover them.
                  </p>
                )}
              </div>
            )}

            {data.sourceRevisions && Object.keys(data.sourceRevisions).length > 0 && (
              <div className="panel p-5">
                <SectionLabel className="mb-2">Evidence versions</SectionLabel>
                <ul className="space-y-1 font-mono text-[10.5px] text-muted-foreground">
                  {Object.entries(data.sourceRevisions).map(([source, revision]) => (
                    <li key={source} className="truncate">
                      {source}: <span className="text-white/70">{String(revision).slice(0, 12)}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
                  The session used an immutable snapshot, so this report can be reproduced even if you later edit a resume or project.
                </p>
              </div>
            )}

            <div className="panel p-5">
              <div className="mb-2 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-white/40" />
                <SectionLabel>How to read this</SectionLabel>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Ratings reflect this interview only. They are not a prediction of hiring outcomes or real-world job performance, and
                unassessed dimensions are reported as such rather than scored as weak.
              </p>
              <Link href="/history" className="mt-3 inline-flex items-center gap-1 text-[11px] text-[color:var(--signal)]">
                Compare with past sessions <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {!report && (
        <div className="panel flex flex-col items-start gap-3 p-6">
          <p className="text-sm text-muted-foreground">No report has been created for this session yet.</p>
          <Button onClick={() => retry.mutate({ sessionId })} disabled={retry.isPending} className="gap-2">
            {retry.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Generate report
          </Button>
        </div>
      )}
    </AppShell>
  );
}
