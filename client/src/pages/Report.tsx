import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill, formatDate, formatDuration } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  Dumbbell,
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
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from "recharts";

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
            <div className="text-sm font-semibold text-white">Scoring your answers against the rubric</div>
            <p className="mt-1 text-xs text-zinc-400">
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
            <section className="panel p-6">
              <SectionLabel className="mb-3">Overall assessment</SectionLabel>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">{report.overallSummary}</p>
              <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/[0.07] pt-4 text-xs text-zinc-400">
                <span>Rubric {data.rubricVersion}</span>
                <span>Evaluator {report.evaluatorVersion ?? "—"}</span>
                <span>Report v{report.reportVersion}</span>
              </div>
            </section>

            <section className="panel p-6">
              <div className="mb-4 flex items-center justify-between">
                <SectionLabel>Dimensions</SectionLabel>
                <span className="text-xs text-zinc-400">1–5 scale · coverage shown per dimension</span>
              </div>
              {dimensions.some(d => d.rating != null) && (
                <div className="panel-quiet mb-6 h-60 w-full p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart
                      data={dimensions.map(d => ({
                        dimension: d.name.replace(" understanding", "").replace(" knowledge", ""),
                        score: d.rating ?? 0,
                        fullMark: 5,
                      }))}
                    >
                      <PolarGrid stroke="rgba(255,255,255,0.1)" />
                      <PolarAngleAxis dataKey="dimension" tick={{ fill: "#9ca3af", fontSize: 11 }} />
                      <Radar
                        name="Score"
                        dataKey="score"
                        stroke="#ff5a1f"
                        fill="#ff5a1f"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="space-y-5">
                {dimensions.map(dimension => (
                  <div key={dimension.key}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-white">{dimension.name}</span>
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
                              : "bg-white/[0.08]"
                          )}
                        />
                      ))}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-300">{dimension.rationale || "No rationale recorded."}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                      <span>Coverage {Math.round(dimension.coverage * 100)}%</span>
                      {dimension.confidence != null && <span>Confidence {Math.round(dimension.confidence * 100)}%</span>}
                      {dimension.evidenceTurnIds.slice(0, 6).map(turnId => (
                        <button
                          key={turnId}
                          onClick={() => jumpToTurn(turnId)}
                          className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[11px] font-semibold text-[#ff7a45] hover:border-orange-400"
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
                        <li key={finding.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                          <div className="text-sm font-semibold text-white">{finding.title}</div>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-300">{finding.detail}</p>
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
                          {(category === "gap" || category === "recommendation") && (
                            <div className="mt-2.5">
                              <Link
                                href={`/training?mode=${category === "gap" ? "gap_defense" : "technical"}&topic=${encodeURIComponent(finding.title)}`}
                                className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--signal)] hover:underline"
                              >
                                <Dumbbell className="h-3 w-3" /> Practice in Training Studio ↗
                              </Link>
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
                  <button onClick={() => setShowAllTurns(value => !value)} className="text-xs font-semibold text-[#ff7a45] hover:underline">
                    {showAllTurns ? "Show latest" : `Show all ${turns.length} turns`}
                  </button>
                )}
              </div>
              <div ref={transcriptRef} className="max-h-[70vh] space-y-4 overflow-y-auto pr-1 scroll-thin">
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
                        "rounded-xl border p-3.5 transition-colors",
                        highlight === turn.id
                          ? "border-orange-500 bg-[#ff5a1f]/15"
                          : "border-white/10 bg-white/[0.025]"
                      )}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span className={cn("label-mono", isInterviewer ? "!text-[#ff8a5c]" : "!text-zinc-200")}>
                          {isInterviewer ? "Interviewer" : "Candidate"} · #{turn.turnIndex}
                        </span>
                        {isInterviewer && turn.turnType !== "question" && (
                          <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                            {turn.turnType.replace(/_/g, " ")}
                          </span>
                        )}
                        {isInterviewer && action && (
                          <span className="rounded-md border border-[#ff5a1f]/35 bg-[#ff5a1f]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#ff8a5c]">
                            {action.replace(/_/g, " ")}
                          </span>
                        )}
                        {!isInterviewer && turn.answerDurationMs ? (
                          <span className="text-xs text-zinc-500">{formatDuration(Math.round(turn.answerDurationMs / 1000))}</span>
                        ) : null}
                      </div>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-100">{turn.text}</p>

                      {!isInterviewer && turn.evaluation && (
                        <div className="mt-3 border-t border-white/10 pt-3">
                          {turn.evaluation.answerSummary && (
                            <p className="text-xs leading-relaxed text-zinc-300">{turn.evaluation.answerSummary}</p>
                          )}
                          {answerRubric.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {answerRubric.map(dim => (
                                <span
                                  key={dim.key}
                                  className={cn(
                                    "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                                    dim.rating == null
                                      ? "border-white/10 bg-white/[0.04] text-zinc-400"
                                      : dim.rating >= 4
                                        ? "border-emerald-400/30 bg-emerald-400/12 text-emerald-300"
                                        : dim.rating >= 3
                                          ? "border-[#ff5a1f]/35 bg-[#ff5a1f]/12 text-[#ff8a5c]"
                                          : "border-amber-400/30 bg-amber-500/12 text-amber-300"
                                  )}
                                  title={dim.rationale}
                                >
                                  {dim.name.split(" ")[0]} {dim.rating ?? "–"}
                                </span>
                              ))}
                            </div>
                          )}
                          {quote && (
                            <p className="mt-2 flex gap-1.5 text-xs italic leading-relaxed text-zinc-400">
                              <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0" /> “{quote}”
                            </p>
                          )}
                          {((turn.evaluation.conceptsMissing ?? []).length > 0 ||
                            (turn.evaluation.uncertaintyFlags ?? []).length > 0) && (
                            <div className="mt-2 space-y-1 text-xs leading-relaxed">
                              {(turn.evaluation.conceptsMissing ?? []).length > 0 && (
                                <p className="text-zinc-300">
                                  <span className="font-semibold text-zinc-200">Not evidenced:</span> {(turn.evaluation.conceptsMissing ?? []).join(", ")}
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
                  <div key={String(label)} className="flex justify-between gap-3 border-b border-white/[0.07] pb-2 last:border-0 last:pb-0">
                    <dt className="text-zinc-400">{label}</dt>
                    <dd className="code font-semibold text-white">{String(value)}</dd>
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
                      <span className={competency.covered ? "font-medium text-white" : "text-zinc-400"}>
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
                      {source}: <span className="font-semibold text-zinc-100">{String(revision).slice(0, 12)}</span>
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
                <ShieldCheck className="h-4 w-4 text-[#ff7a45]" />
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
