import { AppShell } from "@/components/AppShell";
import {
  EmptyState,
  ErrorNote,
  LoadingBlock,
  PageHeader,
  SectionLabel,
  StatBlock,
  StatusPill,
  Waveform,
  formatDate,
} from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { ArrowRight, Check, CircleDashed, Mic, ShieldAlert } from "lucide-react";
import { Link } from "wouter";

export default function Dashboard() {
  const summary = trpc.dashboard.summary.useQuery();

  if (summary.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading your console" />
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

  const hasAudioConsent = data.consents.some(c => c.consentType === "audio_processing" && c.status === "granted");
  const steps = [
    {
      key: "profile",
      done: !!profile,
      title: "Candidate profile",
      detail: profile ? `${profile.displayName}${profile.headline ? ` · ${profile.headline}` : ""}` : "Add your background, skills and goals.",
      href: "/profile",
      action: profile ? "Edit" : "Create",
    },
    {
      key: "resume",
      done: stats.resumes > 0 && stats.confirmedFacts > 0,
      title: "Resume and confirmed facts",
      detail:
        stats.resumes === 0
          ? "Upload a PDF or DOCX resume to extract structured facts."
          : `${stats.resumes} version${stats.resumes === 1 ? "" : "s"} · ${stats.confirmedFacts} confirmed · ${stats.pendingFacts} awaiting review`,
      href: stats.activeResume ? `/resumes/${stats.activeResume.id}` : "/resumes",
      action: stats.resumes === 0 ? "Upload" : "Review",
    },
    {
      key: "job",
      done: stats.jobs > 0,
      title: "Target role",
      detail:
        stats.jobs === 0
          ? "Paste a job description so the interviewer knows what to assess."
          : `${stats.jobs} job profile${stats.jobs === 1 ? "" : "s"} with prioritized competencies.`,
      href: "/jobs",
      action: stats.jobs === 0 ? "Add role" : "Manage",
    },
    {
      key: "interview",
      done: stats.completed > 0,
      title: "Run an interview",
      detail:
        stats.completed === 0
          ? "Prepare a session and speak through it. You can type answers if the microphone fails."
          : `${stats.completed} completed interview${stats.completed === 1 ? "" : "s"} with reports.`,
      href: "/interview/new",
      action: "Start",
    },
  ];

  const readiness = steps.filter(s => s.done).length;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Session console"
        title={profile ? `Welcome back, ${profile.displayName.split(" ")[0]}` : "Welcome to InterviewIQ"}
        description="Your preparation, live sessions and debriefs in one place. Complete the four setup steps, then practise against a specific role."
        actions={
          <Link href="/interview/new">
            <Button className="gap-2 font-mono text-[11px] uppercase tracking-[0.12em]">
              <Mic className="h-3.5 w-3.5" /> New interview
            </Button>
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="panel p-5">
          <div className="mb-4 flex items-center justify-between">
            <SectionLabel>Readiness</SectionLabel>
            <span className="code text-[11px] text-muted-foreground">{readiness} / 4</span>
          </div>
          <div className="mb-5 flex gap-1">
            {steps.map(step => (
              <div key={step.key} className={`h-1 flex-1 rounded-full ${step.done ? "bg-[color:var(--signal)]" : "bg-white/10"}`} />
            ))}
          </div>
          <ol className="space-y-1">
            {steps.map(step => (
              <li key={step.key}>
                <Link
                  href={step.href}
                  className="group flex items-start gap-3 rounded-[5px] px-2 py-2.5 transition-colors hover:bg-white/[0.03]"
                >
                  <span className="mt-0.5">
                    {step.done ? (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[color:var(--ok)]/40 bg-[color:var(--ok)]/10">
                        <Check className="h-3 w-3 text-[color:var(--ok)]" />
                      </span>
                    ) : (
                      <CircleDashed className="h-5 w-5 text-white/25" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] text-white">{step.title}</span>
                    <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">{step.detail}</span>
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground group-hover:text-[color:var(--signal)]">
                    {step.action}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <StatBlock label="Interviews" value={stats.sessions} hint={`${stats.completed} completed`} />
            <StatBlock label="Confirmed facts" value={stats.confirmedFacts} hint={`${stats.pendingFacts} to review`} />
            <StatBlock label="Target roles" value={stats.jobs} />
            <StatBlock label="Projects" value={stats.projects} />
          </div>

          {!hasAudioConsent ? (
            <div className="panel flex items-start gap-3 border-[color:var(--amber)]/25 p-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--amber)]" />
              <div>
                <div className="text-[13px] text-white">Audio consent is recorded per interview</div>
                <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                  Your answers are transcribed to text; raw audio is not retained by default. You will confirm this when you set
                  up a session.
                </p>
                <Link href="/settings" className="mt-2 inline-block text-[12px] text-[color:var(--signal)] hover:underline">
                  Review data controls
                </Link>
              </div>
            </div>
          ) : (
            <div className="panel p-4">
              <div className="flex items-center justify-between">
                <SectionLabel>Consent on file</SectionLabel>
                <StatusPill status="active" />
              </div>
              <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
                Audio processing consent is active. You can revoke it at any time in Data &amp; consent.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <SectionLabel>Recent sessions</SectionLabel>
          <Link href="/history" className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-white">
            View all
          </Link>
        </div>
        {data.recentSessions.length === 0 ? (
          <EmptyState
            title="No interviews yet"
            description="Once your profile and a resume are ready, set up a session against a real job description. The interviewer will adapt to your answers."
            icon={<Waveform bars={40} tone="muted" />}
            action={
              <Link href="/interview/new">
                <Button variant="secondary" size="sm" className="gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em]">
                  Prepare first interview <ArrowRight className="h-3 w-3" />
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="panel divide-y divide-white/[0.05]">
            {data.recentSessions.map(row => (
              <div key={row.session.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13.5px] text-white">{row.jobTitle}</span>
                    <span className="text-[12px] text-muted-foreground">· {row.companyName}</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
                    {formatDate(row.session.createdAt)} · {Math.round(row.session.durationSeconds / 60)} min · {row.session.interviewType.replace("_", " ")}
                  </div>
                </div>
                <StatusPill status={row.session.status} />
                <Link
                  href={row.session.status === "live" || row.session.status === "ready" ? `/interview/${row.session.id}` : `/report/${row.session.id}`}
                  className="font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--signal)] hover:underline"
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
