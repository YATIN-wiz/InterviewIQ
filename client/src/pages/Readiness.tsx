import { AppShell } from "@/components/AppShell";
import { EmptyState, ErrorNote, LoadingBlock, PageHeader, ReadinessRing, SectionLabel } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Dumbbell,
  FileSearch,
  Loader2,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearch } from "wouter";
import { toast } from "sonner";

type ScreeningData = {
  resumeId: string;
  resumeLabel: string;
  jobProfileId: string;
  jobTitle: string;
  companyName: string;
  verdict: "strong_match" | "shortlist" | "borderline" | "needs_tailoring";
  overallScore: number;
  atsCoveragePct: number;
  executiveSummary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  bulletRewrites: Array<{
    currentClaim: string;
    issue: string;
    suggestedRewrite: string;
  }>;
  screeningRisks: Array<{
    title: string;
    severity: "high" | "medium" | "low";
    detail: string;
    mitigationTip: string;
  }>;
  predictedQuestions: Array<{
    question: string;
    focusCompetency: string;
    whyAsked: string;
  }>;
};

const VERDICT_META: Record<
  ScreeningData["verdict"],
  { label: string; tone: string; hint: string }
> = {
  strong_match: {
    label: "Strong match",
    tone: "text-emerald-300 border-emerald-400/30 bg-emerald-400/12",
    hint: "High resume-to-role alignment. Focus on deep technical & trade-off prep.",
  },
  shortlist: {
    label: "Shortlist ready",
    tone: "text-[#ff8a5c] border-[#ff5a1f]/35 bg-[#ff5a1f]/12",
    hint: "Competitive profile. Sharpening a few bullets will lift screen conversion.",
  },
  borderline: {
    label: "Borderline fit",
    tone: "text-amber-300 border-amber-400/30 bg-amber-500/12",
    hint: "Noticeable evidence gaps. Tailor resume bullets and drill gap defense.",
  },
  needs_tailoring: {
    label: "Needs tailoring",
    tone: "text-rose-300 border-rose-400/35 bg-rose-500/12",
    hint: "Core JD keywords or scope signals are missing from the current resume.",
  },
};

const SEVERITY_TONE = {
  high: "text-rose-300 border-rose-400/35 bg-rose-500/12",
  medium: "text-amber-300 border-amber-400/30 bg-amber-500/12",
  low: "text-[#ff8a5c] border-[#ff5a1f]/35 bg-[#ff5a1f]/12",
};

const STORAGE_KEY = "interviewiq:last-screening";

export default function Readiness() {
  const search = useSearch();
  const presetJob = new URLSearchParams(search).get("job") ?? "";
  const resumesQuery = trpc.resumes.list.useQuery();
  const jobsQuery = trpc.jobs.list.useQuery();

  const usableResumes = useMemo(
    () => (resumesQuery.data ?? []).filter(r => r.extractionStatus === "succeeded"),
    [resumesQuery.data]
  );
  const readyJobs = useMemo(
    () => (jobsQuery.data ?? []).filter(j => j.parseStatus === "succeeded"),
    [jobsQuery.data]
  );

  const [resumeId, setResumeId] = useState("");
  const [jobId, setJobId] = useState(presetJob);
  const [result, setResult] = useState<ScreeningData | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ScreeningData) : null;
    } catch {
      return null;
    }
  });

  const selectedResume =
    usableResumes.find(r => r.id === resumeId) ??
    usableResumes.find(r => r.isActive) ??
    usableResumes[0];
  const selectedJob = readyJobs.find(j => j.id === jobId) ?? readyJobs[0];

  useEffect(() => {
    if (presetJob && readyJobs.some(j => j.id === presetJob)) {
      setJobId(presetJob);
    }
  }, [presetJob, readyJobs]);

  const screen = trpc.readiness.screen.useMutation({
    onSuccess: data => {
      setResult(data);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // ignore storage quota
      }
      toast.success("Screening & readiness audit complete");
    },
    onError: error => toast.error(error.message),
  });

  const runScreening = () => {
    if (!selectedResume || !selectedJob) {
      toast.error("Select both a parsed resume and an analyzed target role.");
      return;
    }
    screen.mutate({ resumeId: selectedResume.id, jobProfileId: selectedJob.id });
  };

  if (resumesQuery.isLoading || jobsQuery.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading resumes and target roles" />
      </AppShell>
    );
  }

  const missingSetup = usableResumes.length === 0 || readyJobs.length === 0;
  const verdictMeta = result ? VERDICT_META[result.verdict] : null;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Resume screening"
        title="ATS & Interviewee Readiness"
        description="Simulate a hiring-manager resume screen against a target job description. Spot missing keywords, tighten weak bullets without fabricating experience, and preview likely screening questions."
        actions={
          <Link href="/training">
            <Button variant="outline" size="sm" className="gap-1.5 rounded-full px-4">
              <Dumbbell className="h-3.5 w-3.5 text-emerald-400" /> Training studio
            </Button>
          </Link>
        }
      />

      {missingSetup ? (
        <EmptyState
          title="Add a resume and a target role first"
          description={
            usableResumes.length === 0
              ? "Upload a PDF or DOCX resume and let InterviewIQ extract its facts before running a screening audit."
              : "Save a role from the Job Board or paste a job description under Saved roles so we can audit your resume."
          }
          icon={<FileSearch className="h-6 w-6" />}
          action={
            <Link href={usableResumes.length === 0 ? "/resumes" : "/job-board"}>
              <Button className="gap-1.5 rounded-full px-5">
                {usableResumes.length === 0 ? "Upload resume" : "Browse job board"} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Selector bar */}
          <div className="panel p-6">
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <div>
                <SectionLabel className="mb-1.5">Resume version</SectionLabel>
                <Select value={selectedResume?.id ?? ""} onValueChange={setResumeId}>
                  <SelectTrigger className="w-full rounded-xl border-white/10 bg-white/[0.03]">
                    <SelectValue placeholder="Choose resume" />
                  </SelectTrigger>
                  <SelectContent>
                    {usableResumes.map(r => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.versionLabel} {r.isActive ? "· active" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <SectionLabel className="mb-1.5">Target role</SectionLabel>
                <Select value={selectedJob?.id ?? ""} onValueChange={setJobId}>
                  <SelectTrigger className="w-full rounded-xl border-white/10 bg-white/[0.03]">
                    <SelectValue placeholder="Choose role" />
                  </SelectTrigger>
                  <SelectContent>
                    {readyJobs.map(j => (
                      <SelectItem key={j.id} value={j.id}>
                        {j.jobTitle} · {j.companyName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={runScreening} disabled={screen.isPending} className="h-9 gap-2 rounded-xl px-5">
                {screen.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Screening…
                  </>
                ) : (
                  <>
                    <ScanSearch className="h-3.5 w-3.5" /> Run audit
                  </>
                )}
              </Button>
            </div>
            {screen.error && (
              <div className="mt-4">
                <ErrorNote>{screen.error.message}</ErrorNote>
              </div>
            )}
          </div>

          {result && verdictMeta && (
            <div className="space-y-6">
              {/* Executive Score & Rings */}
              <div className="panel p-6">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold",
                          verdictMeta.tone
                        )}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {verdictMeta.label}
                      </span>
                      <span className="text-xs font-medium text-zinc-400">
                        {result.resumeLabel} → {result.jobTitle} · {result.companyName}
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-100">{result.executiveSummary}</p>
                    <p className="mt-2 text-xs text-zinc-400">{verdictMeta.hint}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-5 self-start lg:self-center">
                    <ReadinessRing score={result.overallScore} label="Role fit" size={102} />
                    <ReadinessRing score={result.atsCoveragePct} label="ATS match" size={102} />
                  </div>
                </div>
              </div>

              {/* Keyword Matrix */}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="panel p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      <SectionLabel className="!text-emerald-300">Matched JD keywords</SectionLabel>
                    </div>
                    <span className="code text-xs font-semibold text-zinc-400">{result.matchedKeywords.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.matchedKeywords.length > 0 ? (
                      result.matchedKeywords.map(kw => (
                        <span
                          key={kw}
                          className="rounded-full border border-emerald-400/30 bg-emerald-400/12 px-2.5 py-1 text-xs font-medium text-emerald-200"
                        >
                          {kw}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-400">No strong keyword matches found yet.</span>
                    )}
                  </div>
                </div>

                <div className="panel p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-amber-300">
                      <XCircle className="h-4 w-4" />
                      <SectionLabel className="!text-amber-300">Missing or weak signals</SectionLabel>
                    </div>
                    <span className="code text-xs font-semibold text-zinc-400">{result.missingKeywords.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.missingKeywords.length > 0 ? (
                      result.missingKeywords.map(kw => (
                        <Link
                          key={kw}
                          href={`/training?mode=gap_defense&topic=${encodeURIComponent(kw)}&job=${result.jobProfileId}`}
                          className="rounded-full border border-amber-400/30 bg-amber-500/12 px-2.5 py-1 text-xs font-medium text-amber-200 transition-colors hover:border-orange-400 hover:bg-[#ff5a1f]/15 hover:text-[#ff8a5c]"
                          title="Click to train gap defense for this topic"
                        >
                          {kw} · train ↗
                        </Link>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-400">No major keyword gaps flagged.</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Bullet Rewrites & Screening Risks */}
              <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
                <div className="panel p-5">
                  <SectionLabel className="mb-3">Grounded resume bullet improvements</SectionLabel>
                  {result.bulletRewrites.length === 0 ? (
                    <p className="text-xs text-zinc-400">No specific bullet rewrites suggested.</p>
                  ) : (
                    <div className="space-y-3">
                      {result.bulletRewrites.map((item, idx) => (
                        <div key={idx} className="panel-quiet space-y-2 p-3.5">
                          <div className="text-xs text-zinc-300">
                            <span className="mr-1.5 font-semibold text-zinc-400">Current:</span>
                            {item.currentClaim}
                          </div>
                          <div className="text-xs text-amber-300">
                            <span className="mr-1.5 font-semibold">Gap:</span>
                            {item.issue}
                          </div>
                          <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.08] px-3 py-2 text-xs leading-relaxed text-zinc-100">
                            <span className="mr-1.5 font-bold text-emerald-300">Suggested rewrite:</span>
                            {item.suggestedRewrite}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="panel p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-400" />
                    <SectionLabel>Recruiter screening risks</SectionLabel>
                  </div>
                  {result.screeningRisks.length === 0 ? (
                    <p className="text-xs text-zinc-400">No significant red flags detected.</p>
                  ) : (
                    <div className="space-y-3">
                      {result.screeningRisks.map((risk, idx) => (
                        <div key={idx} className="panel-quiet space-y-1.5 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">{risk.title}</span>
                            <span
                              className={cn(
                                "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                                SEVERITY_TONE[risk.severity]
                              )}
                            >
                              {risk.severity}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-zinc-300">{risk.detail}</p>
                          <p className="text-xs leading-relaxed font-medium text-[#ff8a5c]">
                            <AlertTriangle className="mr-1 inline h-3 w-3" />
                            {risk.mitigationTip}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Predicted Screening Questions */}
              <div className="panel p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <SectionLabel>Predicted screening questions</SectionLabel>
                  <span className="text-xs text-zinc-400">Drill any question before your live interview</span>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {result.predictedQuestions.map((q, idx) => (
                    <div key={idx} className="panel-quiet glass-interactive flex flex-col justify-between gap-3 p-4">
                      <div>
                        <div className="text-[11px] font-bold text-[#ff7a45]">{q.focusCompetency}</div>
                        <p className="mt-1.5 text-sm font-semibold leading-relaxed text-white">{q.question}</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{q.whyAsked}</p>
                      </div>
                      <Link
                        href={`/training?mode=gap_defense&topic=${encodeURIComponent(q.question)}&job=${result.jobProfileId}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff7a45] hover:underline"
                      >
                        <Dumbbell className="h-3.5 w-3.5" /> Practice in Training Studio <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
