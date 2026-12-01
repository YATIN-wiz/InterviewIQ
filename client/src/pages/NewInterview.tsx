import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { AlertTriangle, ArrowRight, Mic, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { toast } from "sonner";

const DURATIONS = [
  { seconds: 600, label: "10 min", hint: "proof of concept" },
  { seconds: 900, label: "15 min", hint: "focused screen" },
  { seconds: 1800, label: "30 min", hint: "full loop segment" },
  { seconds: 2700, label: "45 min", hint: "deep dive" },
] as const;

const TYPES = [
  { value: "mixed", label: "Mixed", hint: "experience, depth and scenarios" },
  { value: "technical", label: "Technical", hint: "correctness and trade-offs" },
  { value: "project_deep_dive", label: "Project deep dive", hint: "your architecture choices" },
  { value: "behavioral", label: "Behavioural", hint: "collaboration and ownership" },
] as const;

export default function NewInterview() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const presetJob = new URLSearchParams(search).get("job") ?? "";

  const resumes = trpc.resumes.list.useQuery();
  const jobs = trpc.jobs.list.useQuery();
  const summary = trpc.dashboard.summary.useQuery();

  const usableResumes = (resumes.data ?? []).filter(r => r.extractionStatus === "succeeded");
  const readyJobs = (jobs.data ?? []).filter(j => j.parseStatus === "succeeded");
  const [resumeId, setResumeId] = useState("");
  const [jobId, setJobId] = useState(presetJob);
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]["seconds"]>(1800);
  const [type, setType] = useState<(typeof TYPES)[number]["value"]>("mixed");
  const [focus, setFocus] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);

  const selectedResume = usableResumes.find(r => r.id === resumeId) ?? usableResumes.find(r => r.isActive) ?? usableResumes[0];
  const selectedJob = readyJobs.find(j => j.id === jobId) ?? readyJobs[0];

  const jobDetail = trpc.jobs.get.useQuery({ jobId: selectedJob?.id ?? "" }, { enabled: !!selectedJob?.id });

  const prepare = trpc.interviews.prepare.useMutation({
    onSuccess: result => {
      navigate(`/interview/${result.sessionId}`);
    },
    onError: error => toast.error(error.message),
  });

  const blocked = useMemo(() => {
    if (!summary.data) return null;
    if (!summary.data.profile) return { text: "Create your candidate profile first.", href: "/profile", cta: "Open profile" };
    if (usableResumes.length === 0) return { text: "Upload a resume and wait for extraction to finish.", href: "/resumes", cta: "Upload resume" };
    if ((summary.data.stats.confirmedFacts ?? 0) === 0)
      return { text: "Confirm at least one extracted fact so the interviewer has approved context.", href: `/resumes/${usableResumes[0].id}`, cta: "Review facts" };
    if (readyJobs.length === 0) return { text: "Add a target role with a job description.", href: "/jobs", cta: "Add role" };
    return null;
  }, [summary.data, usableResumes, readyJobs]);

  if (summary.isLoading || resumes.isLoading || jobs.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Checking your preparation" />
      </AppShell>
    );
  }

  if (blocked) {
    return (
      <AppShell>
        <PageHeader eyebrow="Interview setup" title="A little preparation first" />
        <div className="panel flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-[color:var(--amber)]" />
            <p className="max-w-xl text-[13px] leading-relaxed text-muted-foreground">{blocked.text}</p>
          </div>
          <Link href={blocked.href}>
            <Button variant="secondary">{blocked.cta}</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  const competencies = jobDetail.data?.competencies ?? [];

  return (
    <AppShell>
      <PageHeader
        eyebrow="Interview setup"
        title="Prepare a session"
        description="Choose the exact context the interviewer may use. When you start, this context is frozen into an immutable snapshot so the session stays reproducible."
      />

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-6">
          <section className="panel p-5">
            <SectionLabel className="mb-3">01 · Resume version</SectionLabel>
            <div className="space-y-2">
              {usableResumes.map(resume => (
                <button
                  key={resume.id}
                  onClick={() => setResumeId(resume.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-[5px] border px-3 py-2.5 text-left transition-colors",
                    selectedResume?.id === resume.id
                      ? "border-[color:var(--signal)]/45 bg-[color:var(--signal)]/[0.06]"
                      : "border-white/[0.08] hover:border-white/20"
                  )}
                >
                  <span>
                    <span className="block text-[13px] text-white">{resume.versionLabel}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {resume.originalFilename} · {resume.pageCount ?? "?"} pages
                    </span>
                  </span>
                  {resume.isActive && <StatusPill status="active" />}
                </button>
              ))}
            </div>
          </section>

          <section className="panel p-5">
            <SectionLabel className="mb-3">02 · Target role</SectionLabel>
            <div className="space-y-2">
              {readyJobs.map(job => (
                <button
                  key={job.id}
                  onClick={() => {
                    setJobId(job.id);
                    setFocus([]);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between rounded-[5px] border px-3 py-2.5 text-left transition-colors",
                    selectedJob?.id === job.id
                      ? "border-[color:var(--signal)]/45 bg-[color:var(--signal)]/[0.06]"
                      : "border-white/[0.08] hover:border-white/20"
                  )}
                >
                  <span>
                    <span className="block text-[13px] text-white">{job.jobTitle}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {job.companyName} · {job.seniority}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel p-5">
            <SectionLabel className="mb-3">03 · Duration</SectionLabel>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DURATIONS.map(item => (
                <button
                  key={item.seconds}
                  onClick={() => setDuration(item.seconds)}
                  className={cn(
                    "rounded-[5px] border px-3 py-3 text-left transition-colors",
                    duration === item.seconds
                      ? "border-[color:var(--signal)]/45 bg-[color:var(--signal)]/[0.06]"
                      : "border-white/[0.08] hover:border-white/20"
                  )}
                >
                  <span className="code block text-[14px] text-white">{item.label}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted-foreground">{item.hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel p-5">
            <SectionLabel className="mb-3">04 · Interview emphasis</SectionLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              {TYPES.map(item => (
                <button
                  key={item.value}
                  onClick={() => setType(item.value)}
                  className={cn(
                    "rounded-[5px] border px-3 py-2.5 text-left transition-colors",
                    type === item.value
                      ? "border-[color:var(--signal)]/45 bg-[color:var(--signal)]/[0.06]"
                      : "border-white/[0.08] hover:border-white/20"
                  )}
                >
                  <span className="block text-[13px] text-white">{item.label}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted-foreground">{item.hint}</span>
                </button>
              ))}
            </div>

            {competencies.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12.5px] text-white">Focus areas</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{focus.length} / 6 selected</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {competencies.map(competency => {
                    const active = focus.includes(competency.name);
                    return (
                      <button
                        key={competency.id}
                        onClick={() =>
                          setFocus(prev =>
                            active ? prev.filter(f => f !== competency.name) : prev.length >= 6 ? prev : [...prev, competency.name]
                          )
                        }
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                          active
                            ? "border-[color:var(--signal)]/50 bg-[color:var(--signal)]/10 text-white"
                            : "border-white/10 text-muted-foreground hover:border-white/25 hover:text-white"
                        )}
                      >
                        {competency.priority <= 2 && <span className="mr-1 text-[color:var(--signal)]">•</span>}
                        {competency.name}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Leave empty for balanced coverage. Priority 1–2 competencies are weighted highest automatically.
                </p>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="panel p-5">
            <SectionLabel className="mb-3">Session brief</SectionLabel>
            <dl className="space-y-2 text-[12.5px]">
              {[
                ["Resume", selectedResume?.versionLabel ?? "—"],
                ["Role", selectedJob ? `${selectedJob.jobTitle} · ${selectedJob.companyName}` : "—"],
                ["Duration", DURATIONS.find(d => d.seconds === duration)?.label ?? "—"],
                ["Emphasis", TYPES.find(t => t.value === type)?.label ?? "—"],
                ["Focus", focus.length ? focus.join(", ") : "Balanced coverage"],
                ["Competencies", `${competencies.length} planned objectives`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-white/[0.05] pb-2 last:border-0 last:pb-0">
                  <dt className="shrink-0 text-muted-foreground">{k}</dt>
                  <dd className="text-right text-white">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="panel p-5">
            <div className="mb-2 flex items-center gap-2">
              <Mic className="h-4 w-4 text-[color:var(--signal)]" />
              <span className="text-[13px] text-white">Voice and audio</span>
            </div>
            <label className="flex items-start gap-2.5 text-[12px] leading-relaxed text-muted-foreground">
              <Checkbox className="mt-0.5" checked={consent} onCheckedChange={value => setConsent(value === true)} />
              <span>
                I consent to my spoken answers being processed for transcription. Raw audio is not retained by default;
                transcripts and assessments are stored so I can review the report. Policy consent-v1.
              </span>
            </label>
            <div className="mt-3 flex items-start gap-2 rounded border border-white/[0.06] bg-white/[0.02] p-2.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/40" />
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Microphone access is requested in the next step. If voice fails, you can type answers in the same session.
              </p>
            </div>
          </div>

          {prepare.error && <ErrorNote>{prepare.error.message}</ErrorNote>}

          <Button
            className="h-11 w-full gap-2 font-mono text-[11px] uppercase tracking-[0.14em]"
            disabled={!consent || prepare.isPending || !selectedResume || !selectedJob}
            onClick={() => {
              if (!selectedResume || !selectedJob) return;
              prepare.mutate({
                resumeId: selectedResume.id,
                jobProfileId: selectedJob.id,
                durationSeconds: duration,
                interviewType: type,
                focusAreas: focus,
                audioConsent: true,
              });
            }}
          >
            {prepare.isPending ? "Preparing…" : "Prepare interview"}
            {!prepare.isPending && <ArrowRight className="h-3.5 w-3.5" />}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            The planner builds coverage objectives and a rubric — not a fixed list of questions.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
