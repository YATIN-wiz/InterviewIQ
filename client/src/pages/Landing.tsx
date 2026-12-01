import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { Button } from "@/components/ui/button";
import { Waveform } from "@/components/SignalBits";
import { ArrowRight, AudioLines, FileSearch, Gauge, ShieldCheck } from "lucide-react";
import { Link } from "wouter";

const STEPS = [
  {
    n: "01",
    title: "It studies you and the role",
    body: "Upload a resume, pick the projects that matter and paste the job description. InterviewIQ extracts facts with their source, then turns the role into prioritized competencies and matches them against your evidence.",
    icon: FileSearch,
  },
  {
    n: "02",
    title: "It interviews, and it listens",
    body: "The interviewer opens with a question grounded in your background. Every answer is assessed before the next question is chosen: dig deeper, challenge an assumption, clarify, or move on to an uncovered competency.",
    icon: AudioLines,
  },
  {
    n: "03",
    title: "You get a debrief with receipts",
    body: "Five separate dimensions, each rated from evidence and quoted from your own answers. Strengths, gaps and the next practice action — never a single opaque score.",
    icon: Gauge,
  },
];

export default function Landing() {
  const { user, loading } = useAuth();
  const primaryHref = user ? "/dashboard" : "#start";

  return (
    <div className="min-h-screen">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[color:var(--signal)]/40 bg-[color:var(--signal)]/[0.07]">
              <span className="flex items-end gap-[2px]">
                {[6, 12, 8, 16, 10].map((h, i) => (
                  <span key={i} className="w-[2px] rounded-full bg-[color:var(--signal)]" style={{ height: h }} />
                ))}
              </span>
            </span>
            <span className="font-mono text-[13px] font-semibold tracking-[0.16em] text-white">INTERVIEWIQ</span>
          </div>
          <nav className="flex items-center gap-5">
            <a href="#how" className="hidden text-[13px] text-muted-foreground hover:text-white sm:block">
              How it works
            </a>
            <a href="#evidence" className="hidden text-[13px] text-muted-foreground hover:text-white sm:block">
              Evidence
            </a>
            {user ? (
              <Link href="/dashboard">
                <Button size="sm" className="font-mono text-[11px] uppercase tracking-[0.12em]">
                  Open console
                </Button>
              </Link>
            ) : (
              <Button
                size="sm"
                className="font-mono text-[11px] uppercase tracking-[0.12em]"
                onClick={() => startLogin()}
                disabled={loading}
              >
                Sign in
              </Button>
            )}
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[color:var(--signal)]/50 to-transparent" />
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:py-24">
          <div>
            <div className="label-mono mb-5 flex items-center gap-2">
              <span className="rec-dot" /> Phase 1 · voice-first mock interviews
            </div>
            <h1 className="text-[34px] font-semibold leading-[1.08] tracking-tight text-white sm:text-[46px]">
              An interviewer who has
              <br />
              actually read your resume.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              InterviewIQ builds a picture of you and the job before the first question, then adapts every follow-up to what you
              actually say. No random question banks. No script. No vanity score.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {user ? (
                <Link href="/dashboard">
                  <Button className="h-11 gap-2 px-5 font-mono text-[11px] uppercase tracking-[0.14em]">
                    Open console <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              ) : (
                <Button
                  id="start"
                  className="h-11 gap-2 px-5 font-mono text-[11px] uppercase tracking-[0.14em]"
                  onClick={() => startLogin()}
                  disabled={loading}
                >
                  Start a practice interview <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              )}
              <a href="#how" className="text-[13px] text-muted-foreground underline-offset-4 hover:text-white hover:underline">
                See how a session runs
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3">
              {[
                ["Resume + JD grounding", "every question traced"],
                ["5 assessment dimensions", "no composite score"],
                ["Consent + deletion", "you control the data"],
              ].map(([a, b]) => (
                <div key={a}>
                  <div className="text-[13px] text-white">{a}</div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{b}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Console mock */}
          <div className="panel corner-ticks relative p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="label-mono">SESSION · SENIOR BACKEND · 30 MIN</span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[color:var(--danger)]">
                <span className="rec-dot !h-1.5 !w-1.5" /> live
              </span>
            </div>
            <Waveform bars={56} className="mb-5 h-10 w-full justify-between" />
            <div className="space-y-3">
              <div className="rounded-md border border-[color:var(--signal)]/20 bg-[color:var(--signal)]/[0.05] p-3">
                <div className="label-mono mb-1 !text-[9px] text-[color:var(--signal)]">Interviewer</div>
                <p className="text-[13px] leading-relaxed text-white">
                  You said the outbox table solved partial failures — what happens when the sweeper itself crashes mid-publish?
                </p>
              </div>
              <div className="rounded-md border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="label-mono mb-1 !text-[9px]">Candidate · 00:41</div>
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  The sweeper is idempotent by event id, so a restart just re-scans unpublished rows…
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4">
              {[
                ["Next action", "follow_up"],
                ["Depth", "2 / 3"],
                ["Coverage", "4 / 10"],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="label-mono !text-[9px]">{k}</div>
                  <div className="code mt-0.5 text-[12px] text-white">{v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="border-y border-white/[0.06] bg-white/[0.012]">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <div className="label-mono mb-3">How it works</div>
          <h2 className="max-w-2xl text-2xl font-semibold text-white sm:text-[30px]">
            Preparation, conversation and assessment are three different jobs.
          </h2>
          <div className="mt-10 grid gap-px overflow-hidden rounded-md border border-white/[0.07] bg-white/[0.07] md:grid-cols-3">
            {STEPS.map(step => (
              <div key={step.n} className="bg-[color:var(--surface-1)] p-6">
                <div className="flex items-center justify-between">
                  <span className="code text-[11px] text-[color:var(--signal)]">{step.n}</span>
                  <step.icon className="h-4 w-4 text-white/30" />
                </div>
                <h3 className="mt-5 text-[15px] font-medium text-white">{step.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="evidence" className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <div className="label-mono mb-3">Assessment stance</div>
            <h2 className="text-2xl font-semibold text-white sm:text-[30px]">Evidence over assumptions.</h2>
            <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground">
              Every extracted claim keeps its source page or file, and every rating keeps the sentence that earned it. When an
              answer does not evidence a concept, the report says so — it does not pretend the interviewer asked about it.
            </p>
            <div className="mt-6 flex items-start gap-3 rounded-md border border-white/[0.07] bg-white/[0.02] p-4">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--signal)]" />
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                Speaking pace, fillers and transcription confidence are reported as delivery diagnostics. They never silently
                reduce a technical-knowledge rating.
              </p>
            </div>
          </div>
          <div className="panel p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="label-mono">DEBRIEF · DIMENSION SAMPLE</span>
              <span className="code text-[10px] text-muted-foreground">rubric v1</span>
            </div>
            <div className="space-y-4">
              {[
                ["Technical knowledge", 3.6, "Explained idempotency and outbox trade-offs; exactly-once was flagged as uncertain."],
                ["Project understanding", 4.0, "Specific ownership of the reconciliation pipeline and its partitioning."],
                ["Problem-solving", 3.2, "Good decomposition, but the failure path for the sweeper was incomplete."],
                ["Role relevance", 3.4, "Covered Kafka, PostgreSQL and Kubernetes; mentorship not evidenced."],
                ["Communication", 4.2, "Structured, direct answers; consistent pace of 132 wpm."],
              ].map(([name, score, note]) => (
                <div key={name as string}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-[13px] text-white">{name}</span>
                    <span className="code text-[12px] text-[color:var(--signal)]">{score} / 5</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full bg-[color:var(--signal)]" style={{ width: `${(Number(score) / 5) * 100}%` }} />
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">{note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            InterviewIQ · Phase 1 · English voice interviews
          </div>
          <div className="text-[11.5px] text-muted-foreground">
            Not a hiring decision, placement prediction or personality assessment.
          </div>
        </div>
      </footer>
    </div>
  );
}
