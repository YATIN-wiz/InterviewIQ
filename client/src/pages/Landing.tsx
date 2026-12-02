import { Button } from "@/components/ui/button";
import { Waveform } from "@/components/SignalBits";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  Compass,
  Dumbbell,
  FileCheck2,
  FileText,
  Globe,
  Globe2,
  HelpCircle,
  Mic,
  ScanSearch,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";

const GUIDE_STEPS = [
  {
    step: 1,
    title: "Upload your resume & confirm facts",
    short: "Upload resume",
    time: "~1 min",
    href: "/resumes",
    cta: "Go to Resumes",
    icon: FileText,
    summary:
      "Start by uploading a PDF or DOCX resume. InterviewIQ extracts your experience, skills, and projects into editable facts so nothing is assumed or made up.",
    tips: [
      "Click Upload resume and choose your PDF or DOCX file.",
      "Review the extracted facts and click Confirm (or edit anything inaccurate).",
      "Optionally add your headline and goals under Profile for better personalization.",
    ],
  },
  {
    step: 2,
    title: "Browse live jobs & check your role fit",
    short: "Pick a target role",
    time: "~30 sec",
    href: "/job-board",
    cta: "Open Job Board",
    icon: BriefcaseBusiness,
    summary:
      "Browse live openings from free public job boards (Remotive & Arbeitnow) or paste any job description you're applying to.",
    tips: [
      "Open the Job board to search real openings with company logos.",
      "Click any role to run an instant AI fit check automatically using your saved resume.",
      "Click Import role to save it to Target roles for full screening and mock interviews.",
    ],
  },
  {
    step: 3,
    title: "Run an ATS & resume readiness check",
    short: "Screen your resume",
    time: "~20 sec",
    href: "/readiness",
    cta: "Open Screening",
    icon: ScanSearch,
    summary:
      "See how a recruiter or ATS views your resume against that role before you apply or interview.",
    tips: [
      "Choose your resume version and target job, then click Run audit.",
      "Review your Role Fit %, ATS keyword coverage, and missing JD signals.",
      "Use the grounded bullet rewrites to sharpen impact without inventing fake metrics.",
    ],
  },
  {
    step: 4,
    title: "Practice tough questions in Training Studio",
    short: "Train weak spots",
    time: "2–5 min",
    href: "/training",
    cta: "Open Training Studio",
    icon: Dumbbell,
    summary:
      "Drill single questions in Technical, STAR Behavioral, System Design, or Gap Defense modes using voice or text.",
    tips: [
      "Click Practice on any gap from your screening audit, or pick a mode directly.",
      "Record with your microphone or type your response, then click Grade my answer.",
      "Check your STAR breakdown and compare against the upgraded rewrite of your own answer.",
    ],
  },
  {
    step: 5,
    title: "Take a full mock interview & read your debrief",
    short: "Mock interview",
    time: "10–30 min",
    href: "/interview/new",
    cta: "Start Mock Interview",
    icon: Mic,
    summary:
      "Sit a realistic, timed interview that listens and adapts every follow-up question to what you just said.",
    tips: [
      "Choose your resume, target job, duration, and interview style (Mixed, Technical, or Behavioral).",
      "Speak your answers or switch to typing anytime — the same assessment engine runs either way.",
      "Finish with a 5-dimension report linking every strength and gap to exact transcript quotes.",
    ],
  },
];

const MARQUEE_TRACKS = [
  "Senior Backend Engineer · Remotive",
  "Full-Stack TypeScript · Arbeitnow",
  "Python & Distributed Systems",
  "Instant ATS 0–100 Breakdown",
  "STAR Behavioral Rubric",
  "System Design & Trade-Offs",
  "Live AI Role-Fit Matching",
  "Grounded Transcript Coaching",
];

const FAQS = [
  {
    q: "Do I need to create an account or sign in?",
    a: "No. Click Open workspace or any guide link and you can start uploading resumes, screening roles, and practicing right away.",
  },
  {
    q: "What if I don't have a microphone?",
    a: "Every interview and training drill includes a Type instead option. You get the exact same adaptive questions, coaching, and feedback report.",
  },
  {
    q: "Does it invent experience on my resume?",
    a: "Never. Resume screening and answer rewrites only reorganize and clarify facts supported by your uploaded resume and confirmed profile.",
  },
];

export default function Landing() {
  const [activeStep, setActiveStep] = useState(0);
  const current = GUIDE_STEPS[activeStep];

  return (
    <div className="min-h-screen text-zinc-100">
      {/* Top Floating Navigation */}
      <header className="glass-header sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ff5a1f] text-white shadow-[0_6px_20px_-4px_rgba(255,90,31,0.6)]">
              <Mic className="h-4 w-4 stroke-[2.2]" />
            </span>
            <span className="text-[15px] font-bold tracking-tight text-white">InterviewIQ</span>
          </Link>
          <nav className="flex items-center gap-6">
            <a href="#bento" className="hidden text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:block">
              Features
            </a>
            <a href="#guide" className="hidden text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:block">
              How to use
            </a>
            <a href="#about" className="hidden text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:block">
              About the Project
            </a>
            <a href="#faq" className="hidden text-sm font-medium text-zinc-400 transition-colors hover:text-white md:block">
              FAQ
            </a>
            <Link href="/dashboard">
              <Button size="sm" className="gap-1.5 rounded-full px-4">
                Launch Studio <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Dramatic Hero with Floating Telemetry */}
        <section className="mx-auto max-w-6xl px-6 pt-12 pb-14 lg:pt-20 lg:pb-20">
          <div className="grid items-center gap-12 lg:grid-cols-[1.06fr_0.94fr]">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#ff5a1f]/30 bg-[#ff5a1f]/12 px-3.5 py-1.5 text-xs font-semibold text-[#ff8a5c]">
                <Compass className="h-3.5 w-3.5 text-[#ff5a1f]" /> No sign-in required · Open career intelligence
              </div>

              <h1 className="text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[56px]">
                Turn your resume into an{" "}
                <span className="bg-gradient-to-r from-[#ff5a1f] via-[#ff8a3d] to-[#facc15] bg-clip-text text-transparent">
                  unfair interview edge.
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-[17px]">
                Screen real public job listings against your resume, pinpoint missing ATS keywords in seconds, and rehearse with an adaptive interviewer that cites your exact experience.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link href="/dashboard">
                  <Button size="lg" className="gap-2 rounded-full px-6 text-sm">
                    Open Workspace <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/job-board">
                  <Button size="lg" variant="outline" className="gap-2 rounded-full px-5 text-sm">
                    <Globe className="h-4 w-4 text-[#ff7a45]" /> Explore Live Jobs
                  </Button>
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-xs font-medium text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Auto AI fit from saved resume
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#ff7a45]" /> Instant 0–100 ATS score
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-amber-400" /> Voice &amp; text mock interviews
                </span>
              </div>
            </div>

            {/* Hero Editorial Photo + Live Floating Badges */}
            <div className="relative">
              <div className="pointer-events-none absolute -inset-4 -z-10 rounded-3xl bg-radial from-[#ff5a1f]/20 via-transparent to-transparent blur-2xl" />

              <div className="panel overflow-hidden p-2.5">
                <div className="relative overflow-hidden rounded-xl">
                  <img
                    src="/images/hero-interview.jpg"
                    alt="Candidate practicing a video interview at a sunlit desk"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0b0f]/90 via-transparent to-[#0a0b0f]/25" />

                  {/* Top floating voice badge */}
                  <div className="absolute top-3 right-3 flex items-center gap-2.5 rounded-full border border-white/15 bg-[#0a0b0f]/80 px-3.5 py-1.5 backdrop-blur-md">
                    <span className="rec-dot !h-2 !w-2" />
                    <Waveform bars={12} className="!h-4" />
                    <span className="text-[11px] font-semibold text-zinc-200">Adaptive Session</span>
                  </div>

                  {/* Bottom floating telemetry card */}
                  <div className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-[#0e1017]/88 px-4 py-3 backdrop-blur-md">
                    <div>
                      <div className="text-xs font-bold text-white">Senior Full-Stack Engineer</div>
                      <div className="text-[11px] text-zinc-400">Matched against active resume · 5 competencies ready</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-emerald-400/35 bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-300">
                        88% Match
                      </span>
                      <span className="rounded-full border border-[#ff5a1f]/40 bg-[#ff5a1f]/20 px-2.5 py-1 text-xs font-bold text-[#ff8a5c]">
                        Grade A+
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Kinetic Role & Capability Marquee */}
        <div className="marquee-mask border-y border-white/[0.07] bg-white/[0.015] py-3.5 overflow-hidden">
          <div className="animate-marquee gap-4">
            {[...MARQUEE_TRACKS, ...MARQUEE_TRACKS].map((item, idx) => (
              <div
                key={idx}
                className="flex shrink-0 items-center gap-2 rounded-full border border-white/[0.08] bg-[#141720] px-4 py-1.5 text-xs font-medium text-zinc-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff5a1f]" />
                {item}
              </div>
            ))}
          </div>
        </div>

        {/* Competition Bento Feature Showcase */}
        <section id="bento" className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-1.5 text-xs font-bold tracking-wide text-[#ff7a45]">Everything in one console</div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">Built for real candidate breakthroughs</h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-zinc-400">
              Every step shares your verified resume facts — zero invented experience, zero guesswork.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Bento 1: Live Job Board (7 cols) */}
            <div className="panel glass-interactive flex flex-col justify-between overflow-hidden p-6 lg:col-span-7">
              <div className="grid items-center gap-6 sm:grid-cols-[1fr_0.95fr]">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ff5a1f]/30 bg-[#ff5a1f]/12 px-2.5 py-1 text-[11px] font-semibold text-[#ff8a5c]">
                    <Globe className="h-3 w-3" /> Live Job Console
                  </span>
                  <h3 className="mt-3 text-xl font-bold text-white">Real public openings with instant AI fit</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    Click any live listing from Remotive or Arbeitnow — InterviewIQ automatically scores your saved resume against it and highlights your top gaps.
                  </p>
                  <Link href="/job-board">
                    <Button variant="secondary" size="sm" className="mt-4 gap-1.5 rounded-full text-xs">
                      Open Job Board <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
                <div className="overflow-hidden rounded-xl border border-white/10">
                  <img
                    src="/images/resume-prep.jpg"
                    alt="Clean workspace for reviewing live job openings"
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Bento 2: Instant ATS Checker (5 cols) */}
            <div className="panel glass-interactive flex flex-col justify-between p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <FileCheck2 className="h-3 w-3" /> ATS Score Checker
                  </span>
                  <span className="code text-xs font-bold text-emerald-300">91 / 100</span>
                </div>
                <h3 className="mt-3 text-xl font-bold text-white">Audit resume parseability &amp; impact</h3>
                <div className="mt-4 space-y-2.5">
                  {[
                    { label: "Keywords matched", val: 92, color: "bg-emerald-400" },
                    { label: "Quantified bullets", val: 85, color: "bg-[#ff5a1f]" },
                    { label: "Section clarity", val: 96, color: "bg-amber-400" },
                  ].map(bar => (
                    <div key={bar.label}>
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-zinc-400">{bar.label}</span>
                        <span className="code font-semibold text-white">{bar.val}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div className={cn("h-full rounded-full", bar.color)} style={{ width: `${bar.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <Link href="/ats">
                <Button variant="secondary" size="sm" className="mt-5 w-full justify-between rounded-full text-xs">
                  Check my ATS score <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            {/* Bento 3: Training Studio (5 cols) */}
            <div className="panel glass-interactive flex flex-col justify-between p-6 lg:col-span-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
                  <Dumbbell className="h-3 w-3" /> Answer Training Studio
                </span>
                <h3 className="mt-3 text-xl font-bold text-white">Drill single questions by voice or text</h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                  Target weak spots with instant rubric scoring, STAR verification, and grounded answer rewrites.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {["Technical", "STAR Behavioral", "Gap Defense", "System Design"].map(mode => (
                    <div key={mode} className="panel-quiet px-3 py-2 text-[11px] font-medium text-zinc-200">
                      <Sparkles className="mr-1.5 inline h-3 w-3 text-[#ff7a45]" />
                      {mode}
                    </div>
                  ))}
                </div>
              </div>
              <Link href="/training">
                <Button variant="secondary" size="sm" className="mt-5 w-full justify-between rounded-full text-xs">
                  Launch quick drill <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>

            {/* Bento 4: Adaptive Mock Interviews (7 cols) */}
            <div className="panel glass-interactive flex flex-col justify-between overflow-hidden p-6 lg:col-span-7">
              <div className="grid items-center gap-6 sm:grid-cols-[0.95fr_1fr]">
                <div className="overflow-hidden rounded-xl border border-white/10">
                  <img
                    src="/images/coaching-session.jpg"
                    alt="Modern coaching discussion for adaptive mock interviews"
                    loading="lazy"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/30 bg-rose-400/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300">
                    <Mic className="h-3 w-3" /> Adaptive Mock Interviews
                  </span>
                  <h3 className="mt-3 text-xl font-bold text-white">Realistic follow-ups &amp; cited debriefs</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                    The interviewer listens, probes deeper where needed, and ends with a 5-dimension report citing your exact transcript lines.
                  </p>
                  <Link href="/interview/new">
                    <Button size="sm" className="mt-4 gap-1.5 rounded-full text-xs">
                      Start Mock Interview <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clear New User Step-by-Step Guide */}
        <section id="guide" className="mx-auto max-w-6xl px-6 py-12">
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-1.5 text-xs font-bold text-[#ff7a45]">New here? Start here</div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">How to use InterviewIQ in 5 simple steps</h2>
              <p className="mt-2 max-w-2xl text-sm text-zinc-400">
                Follow these steps in order — click any step below to see what to do and jump straight there.
              </p>
            </div>
            <Link href="/resumes">
              <Button variant="outline" className="gap-1.5 rounded-full">
                Start at Step 1 <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-[0.95fr_1.15fr]">
            <div className="space-y-2.5">
              {GUIDE_STEPS.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeStep;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={cn(
                      "w-full rounded-2xl border p-4 text-left transition-all",
                      active
                        ? "border-[#ff5a1f]/55 bg-[#ff5a1f]/[0.09] shadow-[0_0_24px_-12px_rgba(255,90,31,0.5)]"
                        : "border-white/[0.08] bg-[#12141c] hover:border-white/20"
                    )}
                  >
                    <div className="flex items-center gap-3.5">
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold",
                          active ? "bg-[#ff5a1f] text-white" : "bg-white/[0.07] text-zinc-300"
                        )}
                      >
                        {item.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-bold text-white">{item.short}</span>
                          <span className="text-[11px] text-zinc-400">{item.time}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{item.title}</p>
                      </div>
                      <Icon className={cn("h-4 w-4 shrink-0", active ? "text-[#ff7a45]" : "text-zinc-500")} />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="panel flex flex-col justify-between p-6 sm:p-8">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full border border-[#ff5a1f]/35 bg-[#ff5a1f]/12 px-3 py-1 text-xs font-semibold text-[#ff8a5c]">
                    Step {current.step} of {GUIDE_STEPS.length} · {current.time}
                  </span>
                  <current.icon className="h-5 w-5 text-[#ff7a45]" />
                </div>
                <h3 className="mt-5 text-2xl font-bold text-white">{current.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">{current.summary}</p>

                <div className="mt-6 space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-400">What to do:</div>
                  {current.tips.map((tip, i) => (
                    <div key={i} className="panel-quiet flex items-start gap-3 px-4 py-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[11px] font-bold text-emerald-300">
                        {i + 1}
                      </span>
                      <span className="text-sm leading-relaxed text-zinc-200">{tip}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={activeStep === 0}
                    onClick={() => setActiveStep(s => Math.max(0, s - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={activeStep === GUIDE_STEPS.length - 1}
                    onClick={() => setActiveStep(s => Math.min(GUIDE_STEPS.length - 1, s + 1))}
                  >
                    Next step
                  </Button>
                </div>
                <Link href={current.href}>
                  <Button className="gap-2 rounded-full px-5">
                    {current.cta} <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* About the Project & UN SDG 8 */}
        <section id="about" className="mx-auto max-w-6xl px-6 py-12">
          <div className="panel overflow-hidden p-6 sm:p-9">
            <div className="grid gap-8 lg:grid-cols-[1.05fr_1.15fr] lg:items-start">
              <div>
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-rose-400/35 bg-rose-500/12 px-3.5 py-1 text-xs font-semibold text-rose-300">
                  <Globe2 className="h-3.5 w-3.5" /> UN Sustainable Development Goal 8
                </div>
                <h2 className="text-2xl font-bold text-white sm:text-3xl">About the Project</h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  InterviewIQ is an open, accessible career-readiness platform built to make high-quality resume screening and
                  interview coaching available to everyone — not just candidates who can afford private career coaches or
                  insider referrals.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                  By combining transparent resume-to-role matching, targeted practice drills, and adaptive mock interviews with
                  cited feedback, the platform helps job seekers identify real skill gaps, communicate their experience clearly,
                  and transition smoothly into meaningful work.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  Why InterviewIQ aligns with SDG 8 — Decent Work &amp; Economic Growth
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      tag: "Target 8.5 · Equal opportunity",
                      title: "Merit-based readiness",
                      body: "Gives every candidate free ATS screening and interview feedback, lowering barriers for first-generation and underrepresented applicants.",
                      box: "border-[#ff5a1f]/25 bg-[#ff5a1f]/[0.06]",
                      tagCls: "text-[#ff8a5c]",
                    },
                    {
                      tag: "Target 8.6 · Youth employment",
                      title: "Bridging school to work",
                      body: "Turns real job descriptions into structured STAR and technical drills so students and early-career talent build job-ready confidence.",
                      box: "border-emerald-400/25 bg-emerald-500/[0.06]",
                      tagCls: "text-emerald-300",
                    },
                    {
                      tag: "Inclusive assessment",
                      title: "No accent or delivery bias",
                      body: "Evaluates technical accuracy and reasoning from transcript evidence — never penalizing accent, speaking pace, or nerve pauses.",
                      box: "border-amber-400/25 bg-amber-500/[0.06]",
                      tagCls: "text-amber-300",
                    },
                    {
                      tag: "Open access",
                      title: "Zero friction to start",
                      body: "Requires no sign-in or paid subscription, and connects directly to live public job boards so users can go from prep to applying.",
                      box: "border-rose-400/25 bg-rose-500/[0.06]",
                      tagCls: "text-rose-300",
                    },
                  ].map(card => (
                    <div key={card.title} className={cn("rounded-xl border p-4", card.box)}>
                      <div className={cn("text-[11px] font-semibold", card.tagCls)}>{card.tag}</div>
                      <div className="mt-1 text-sm font-bold text-white">{card.title}</div>
                      <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{card.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Friendly FAQ */}
        <section id="faq" className="mx-auto max-w-6xl px-6 pt-8 pb-20">
          <div className="mb-6 flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#ff7a45]" />
            <h2 className="text-xl font-bold text-white">Good to know</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {FAQS.map(item => (
              <div key={item.q} className="panel p-5">
                <h3 className="text-sm font-bold text-white">{item.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
