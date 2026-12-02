import { AppShell } from "@/components/AppShell";
import {
  EmptyState,
  ErrorNote,
  LoadingBlock,
  PageHeader,
  ReadinessRing,
  StatusPill,
  formatDate,
} from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ArrowRight, Check, CircleDashed, Compass, Dumbbell, FileCheck2, Globe, Mic, ScanSearch } from "lucide-react";
import { Link } from "wouter";

export default function Dashboard() {
  const summary = trpc.dashboard.summary.useQuery();

  if (summary.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading your workspace" />
      </AppShell>
    );
  }
  if (summary.error) {
    return (
      <AppShell>
        <ErrorNote>{summary.error.message}</ErrorNote>
      </AppShell>
    );
  }

  const data = summary.data!;
  const { stats, profile } = data;

  const steps = [
    {
      key: "profile",
      done: !!profile,
      title: "Candidate profile",
      detail: profile
        ? `${profile.displayName}${profile.headline ? ` · ${profile.headline}` : ""}`
        : "Add your background, skills and career goals.",
      href: "/profile",
      action: profile ? "Edit" : "Set up",
    },
    {
      key: "resume",
      done: stats.resumes > 0 && stats.confirmedFacts > 0,
      title: "Resume & confirmed facts",
      detail:
        stats.resumes === 0
          ? "Upload a PDF or DOCX resume to extract your experience."
          : `${stats.resumes} resume${stats.resumes === 1 ? "" : "s"} · ${stats.confirmedFacts} confirmed · ${stats.pendingFacts} to review`,
      href: stats.activeResume ? `/resumes/${stats.activeResume.id}` : "/resumes",
      action: stats.resumes === 0 ? "Upload" : "Review",
    },
    {
      key: "job",
      done: stats.jobs > 0,
      title: "Target role",
      detail:
        stats.jobs === 0
          ? "Import a live job from the Job board or paste a job description."
          : `${stats.jobs} saved role${stats.jobs === 1 ? "" : "s"} ready for screening & interviews.`,
      href: "/job-board",
      action: stats.jobs === 0 ? "Browse roles" : "Open board",
    },
    {
      key: "interview",
      done: stats.completed > 0,
      title: "Practice interview",
      detail:
        stats.completed === 0
          ? "Run a voice or text mock interview tailored to your role."
          : `${stats.completed} completed interview${stats.completed === 1 ? "" : "s"} with reports.`,
      href: "/interview/new",
      action: "Start",
    },
  ];

  const readiness = steps.filter(s => s.done).length;
  const nextStep = steps.find(s => !s.done) ?? null;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Workspace"
        title={profile ? `Welcome back, ${profile.displayName.split(" ")[0]}` : "Welcome to InterviewIQ"}
        description="Prepare your resume, check your fit on live roles, and sharpen your answers."
        actions={
          <Link href="/interview/new">
            <Button className="gap-2 rounded-full px-5">
              <Mic className="h-4 w-4" /> New interview
            </Button>
          </Link>
        }
      />

      {nextStep && (
        <div className="panel mb-6 flex flex-wrap items-center justify-between gap-4 border-[#ff5a1f]/30 bg-gradient-to-r from-[#ff5a1f]/12 via-[#f59e0b]/[0.07] to-transparent p-5">
          <div className="flex items-start gap-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ff5a1f] text-white">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-bold text-white">Recommended next step: {nextStep.title}</div>
              <p className="mt-0.5 text-xs text-zinc-300">{nextStep.detail}</p>
            </div>
          </div>
          <Link href={nextStep.href}>
            <Button size="sm" className="gap-1.5 rounded-full px-4">
              {nextStep.action} <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Obsidian Metrics Bar */}
      <div className="panel mb-6 grid grid-cols-2 divide-y divide-white/[0.07] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          { label: "Interviews", value: stats.sessions, hint: `${stats.completed} completed`, accent: "text-[#ff7a45]" },
          { label: "Confirmed facts", value: stats.confirmedFacts, hint: `${stats.pendingFacts} awaiting review`, accent: "text-emerald-400" },
          { label: "Target roles", value: stats.jobs, hint: "Saved job profiles", accent: "text-amber-300" },
          { label: "Projects", value: stats.projects, hint: "Linked evidence", accent: "text-rose-400" },
        ].map(m => (
          <div key={m.label} className="px-5 py-4">
            <div className="text-xs font-medium text-zinc-400">{m.label}</div>
            <div className={`code mt-1 text-2xl font-bold ${m.accent}`}>{m.value}</div>
            <div className="mt-0.5 text-[11.5px] text-zinc-500">{m.hint}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        {/* Setup checklist */}
        <div className="panel p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">Setup checklist</h2>
              <p className="mt-0.5 text-xs text-zinc-400">{readiness} of 4 steps complete</p>
            </div>
            <ReadinessRing score={(readiness / 4) * 100} label="Ready" size={68} />
          </div>
          <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#ff5a1f] via-amber-400 to-emerald-400 transition-all duration-500"
              style={{ width: `${(readiness / 4) * 100}%` }}
            />
          </div>
          <ol className="divide-y divide-white/[0.06]">
            {steps.map(step => (
              <li key={step.key}>
                <Link
                  href={step.href}
                  className="group flex items-center gap-3.5 py-3 transition-colors hover:text-white"
                >
                  {step.done ? (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <CircleDashed className="h-6 w-6 shrink-0 text-zinc-600" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-zinc-100">{step.title}</div>
                    <div className="truncate text-xs text-zinc-400">{step.detail}</div>
                  </div>
                  <span className="text-xs font-semibold text-[#ff7a45] group-hover:underline">
                    {step.action} →
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>

        {/* Quick Tools */}
        <div className="space-y-3.5">
          <Link href="/job-board" className="panel glass-interactive block p-4.5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ff5a1f]/15 text-[#ff7a45]">
                <Globe className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Live job board</span>
                  <ArrowRight className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Browse real openings and check AI role fit automatically against your resume.
                </p>
              </div>
            </div>
          </Link>

          <Link href="/ats" className="panel glass-interactive block p-4.5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">ATS score checker</span>
                  <ArrowRight className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Instant 0–100 ATS score, keyword match, and quantified impact audit.
                </p>
              </div>
            </div>
          </Link>

          <Link href="/readiness" className="panel glass-interactive block p-4.5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                <ScanSearch className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Resume screening</span>
                  <ArrowRight className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Catch recruiter concerns and get grounded bullet rewrites before applying.
                </p>
              </div>
            </div>
          </Link>

          <Link href="/training" className="panel glass-interactive block p-4.5">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
                <Dumbbell className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Training studio</span>
                  <ArrowRight className="h-4 w-4 text-zinc-500" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Drill Technical, STAR Behavioral, System Design, or Gap Defense questions.
                </p>
              </div>
            </div>
          </Link>

          <div className="panel-quiet px-4 py-3 text-xs leading-relaxed text-zinc-400">
            Audio answers are transcribed only and never stored by default.{" "}
            <Link href="/settings" className="font-semibold text-[#ff7a45] hover:underline">
              Privacy settings
            </Link>
          </div>
        </div>
      </div>

      {/* Recent sessions */}
      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-zinc-200">Recent sessions</h2>
          <Link href="/history" className="text-xs font-semibold text-[#ff7a45] hover:underline">
            View all
          </Link>
        </div>
        {data.recentSessions.length === 0 ? (
          <EmptyState
            title="No interviews yet"
            description="Complete your profile and add a target role, then run your first mock interview."
            action={
              <Link href="/interview/new">
                <Button variant="outline" size="sm" className="gap-1.5 rounded-full px-4">
                  Prepare first interview <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="panel divide-y divide-white/[0.06]">
            {data.recentSessions.map(row => (
              <div key={row.session.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-white">{row.jobTitle}</span>
                    <span className="text-xs text-zinc-400">· {row.companyName}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-zinc-500">
                    {formatDate(row.session.createdAt)} · {Math.round(row.session.durationSeconds / 60)} min ·{" "}
                    {row.session.interviewType.replace(/_/g, " ")}
                  </div>
                </div>
                <StatusPill status={row.session.status} />
                <Link
                  href={
                    row.session.status === "live" || row.session.status === "ready"
                      ? `/interview/${row.session.id}`
                      : `/report/${row.session.id}`
                  }
                  className="text-xs font-semibold text-[#ff7a45] hover:underline"
                >
                  {row.session.status === "completed" ? "Report" : row.session.status === "live" ? "Resume" : "Open"}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
