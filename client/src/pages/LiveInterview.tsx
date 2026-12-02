import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { useRecorder, useSpeaker } from "@/hooks/useRecorder";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Mic,
  PhoneOff,
  Play,
  Repeat2,
  Send,
  Square,
  Volume2,
  VolumeX,
  HelpCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useRoute } from "wouter";
import { toast } from "sonner";

type Turn = {
  id: string;
  turnIndex: number;
  speaker: string;
  turnType: string;
  text: string;
  transcriptionConfidence?: string | number | null;
  answerDurationMs?: number | null;
};

const PREP_STEPS = [
  "Reading the job description…",
  "Matching confirmed resume facts to competencies…",
  "Choosing which claims need probing…",
  "Building coverage objectives and the rubric…",
];

const formatClock = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
};

const blobToBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export default function LiveInterview() {
  const [, params] = useRoute("/interview/:id");
  const sessionId = params?.id ?? "";
  const utils = trpc.useUtils();
  const speaker = useSpeaker();
  const [prepStep, setPrepStep] = useState(0);

  const sessionQuery = trpc.interviews.get.useQuery(
    { sessionId },
    {
      enabled: !!sessionId,
      refetchInterval: query => (query.state.data?.session.status === "preparing" ? 1600 : false),
    }
  );

  const data = sessionQuery.data;
  const status = data?.session.status ?? "preparing";

  const [remaining, setRemaining] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [draft, setDraft] = useState("");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [sttModel, setSttModel] = useState<string | null>(null);
  const [pendingAnswer, setPendingAnswer] = useState<string | null>(null);
  const [textMode, setTextMode] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [closing, setClosing] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const transcriptRef = useRef<HTMLDivElement | null>(null);

  const recorder = useRecorder({
    onAutoStop: () => undefined,
  });

  useEffect(() => {
    if (data?.session.remainingTimeSeconds != null && remaining == null) {
      setRemaining(data.session.remainingTimeSeconds);
    }
  }, [data?.session.remainingTimeSeconds, remaining]);

  useEffect(() => {
    if (status === "paused") setPaused(true);
  }, [status]);

  useEffect(() => {
    if (status !== "preparing") return;
    const timer = window.setInterval(() => setPrepStep(step => (step + 1) % PREP_STEPS.length), 3800);
    return () => window.clearInterval(timer);
  }, [status]);

  const turns: Turn[] = useMemo(() => (data?.turns ?? []) as Turn[], [data?.turns]);
  const lastInterviewer = [...turns].reverse().find(t => t.speaker === "interviewer");
  const currentQuestion = lastInterviewer?.text ?? "";
  const plan = data?.plan ?? null;

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [turns.length, pendingAnswer]);

  const start = trpc.interviews.start.useMutation({
    onSuccess: async result => {
      setRemaining(result.remainingSeconds);
      await sessionQuery.refetch();
      speaker.speak(result.openingText);
    },
    onError: error => setLastError(error.message),
  });

  const transcribe = trpc.interviews.transcribe.useMutation({
    onSuccess: result => {
      setDraft(result.text);
      setConfidence(result.confidence ?? null);
      setSttModel(result.sttModel ?? null);
      setTranscribing(false);
      if (!result.text.trim()) {
        toast.message("We could not hear anything", { description: "Try again, or type your answer." });
        setTextMode(true);
      }
    },
    onError: error => {
      setTranscribing(false);
      setLastError(error.message);
      setTextMode(true);
    },
  });

  const submit = trpc.interviews.submitAnswer.useMutation({
    onSuccess: async result => {
      setPendingAnswer(null);
      setDraft("");
      setConfidence(null);
      setSttModel(null);
      setRemaining(result.remainingSeconds);
      setLastError(null);
      if (result.sessionStatus === "completed" || result.wrapUp) setClosing(true);
      await utils.interviews.get.invalidate({ sessionId });
      speaker.speak(result.spokenText);
    },
    onError: error => {
      setLastError(error.message);
      toast.error("Answer not saved", { description: "Your text is kept below — try sending again." });
    },
  });

  const clarify = trpc.interviews.clarify.useMutation({
    onSuccess: async result => {
      await utils.interviews.get.invalidate({ sessionId });
      speaker.speak(result.text);
    },
    onError: error => setLastError(error.message),
  });

  const end = trpc.interviews.end.useMutation({
    onSuccess: async () => {
      setConfirmEnd(false);
      await utils.interviews.get.invalidate({ sessionId });
      setClosing(true);
    },
    onError: error => setLastError(error.message),
  });

  const setPause = trpc.interviews.setPaused.useMutation({
    onSuccess: async result => {
      setPaused(result.status === "paused");
      setRemaining(result.remainingSeconds);
      await utils.interviews.get.invalidate({ sessionId });
    },
    onError: error => setLastError(error.message),
  });

  const retryPrepare = trpc.interviews.retryPrepare.useMutation({
    onSuccess: async () => {
      await utils.interviews.get.invalidate({ sessionId });
    },
    onError: error => setLastError(error.message),
  });

  const busy = submit.isPending || transcribe.isPending || end.isPending;
  const isLive = status === "live" || status === "paused";

  useEffect(() => {
    if (!isLive || paused || closing) return;
    const timer = window.setInterval(() => setRemaining(value => (value == null ? value : Math.max(0, value - 1))), 1000);
    return () => window.clearInterval(timer);
  }, [isLive, paused, closing]);

  const beginRecording = async () => {
    if (busy || paused) return;
    speaker.cancel();
    setLastError(null);
    setDraft("");
    setConfidence(null);
    setSttModel(null);
    try {
      await recorder.start();
    } catch {
      setTextMode(true);
    }
  };

  const finishRecording = async () => {
    const result = await recorder.stopAndGet();
    if (!result.blob || result.blob.size < 1200) {
      setTextMode(true);
      toast.message("Recording was too short", { description: "Type your answer below or try the microphone again." });
      return;
    }
    setTranscribing(true);
    try {
      const audioBase64 = await blobToBase64(result.blob);
      transcribe.mutate({ sessionId, audioBase64, mimeType: result.mimeType.split(";")[0] || "audio/webm" });
    } catch {
      setTranscribing(false);
      setTextMode(true);
    }
  };

  const sendAnswer = () => {
    const text = draft.trim();
    if (text.length < 2 || busy) return;
    setPendingAnswer(text);
    submit.mutate({
      sessionId,
      answerText: text,
      answerDurationMs: recorder.seconds > 0 ? recorder.seconds * 1000 : undefined,
      transcriptionConfidence: confidence ?? undefined,
      sttModel: sttModel ?? undefined,
    });
  };

  if (sessionQuery.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Opening the session" />
      </AppShell>
    );
  }

  if (sessionQuery.error || !data) {
    return (
      <AppShell>
        <PageHeader eyebrow="Interview" title="Session unavailable" />
        <ErrorNote>{sessionQuery.error?.message ?? "This interview could not be found."}</ErrorNote>
        <Link href="/history" className="mt-4 inline-block text-sm text-[color:var(--signal)]">
          Back to history
        </Link>
      </AppShell>
    );
  }

  // ---------------------------------------------------------------- preparing
  if (status === "preparing" || status === "draft") {
    return (
      <AppShell>
        <PageHeader
          eyebrow="Interview · preparing"
          title="Building your interview plan"
          description="The planner is reading your confirmed facts against the role and choosing where to probe. This usually takes under a minute."
        />
        <div className="grid gap-6 lg:grid-cols-[1fr_0.8fr]">
          <div className="panel corner-ticks p-7">
            <div className="mb-6 flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-[color:var(--signal)]" />
              <div>
                <div className="text-[15px] text-white">Planning the conversation</div>
                <div className="font-mono text-[11px] text-muted-foreground">{PREP_STEPS[prepStep]}</div>
              </div>
            </div>
            <div className="space-y-2">
              {PREP_STEPS.map((step, index) => (
                <div key={step} className="flex items-center gap-2 text-[12.5px]">
                  <span
                    className={cn(
                      "inline-block h-1.5 w-1.5 rounded-full",
                      index < prepStep ? "bg-[color:var(--ok)]" : index === prepStep ? "bg-[color:var(--signal)]" : "bg-white/15"
                    )}
                  />
                  <span className={index <= prepStep ? "text-white/80" : "text-muted-foreground"}>{step}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="panel p-6">
            <SectionLabel className="mb-3">Session</SectionLabel>
            <dl className="space-y-2 text-[12.5px]">
              <div className="flex justify-between border-b border-white/[0.05] pb-2">
                <dt className="text-muted-foreground">Role</dt>
                <dd className="text-white">{data.job ? `${data.job.jobTitle} · ${data.job.companyName}` : "—"}</dd>
              </div>
              <div className="flex justify-between border-b border-white/[0.05] pb-2">
                <dt className="text-muted-foreground">Duration</dt>
                <dd className="code text-white">{formatClock(data.session.durationSeconds)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusPill status={status} />
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">
              You can leave this page; the plan keeps building in the background and the session will wait for you.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  // ---------------------------------------------------------------- failed
  if (status === "failed") {
    return (
      <AppShell>
        <PageHeader eyebrow="Interview · failed" title="The plan could not be built" />
        <div className="panel max-w-2xl p-6">
          <ErrorNote>{data.session.preparationError ?? "Preparation failed for an unknown reason."}</ErrorNote>
          <div className="mt-4 flex gap-2">
            <Button disabled={retryPrepare.isPending} onClick={() => retryPrepare.mutate({ sessionId })}>
              {retryPrepare.isPending ? "Retrying…" : "Retry preparation"}
            </Button>
            <Link href="/interview/new">
              <Button variant="secondary">Start a new session</Button>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  // ---------------------------------------------------------------- completed / abandoned landing
  if (status === "completed" || status === "abandoned") {
    return (
      <AppShell>
        <PageHeader eyebrow="Interview · closed" title={status === "completed" ? "This interview is complete" : "This interview was abandoned"} />
        <div className="panel flex flex-wrap items-center justify-between gap-4 p-6">
          <p className="max-w-xl text-sm text-muted-foreground">
            {status === "completed"
              ? "Your evidence-backed report is available, with per-dimension ratings, cited answers and practice actions."
              : "No report was generated because the session ended early. You can start a fresh session whenever you are ready."}
          </p>
          <div className="flex gap-2">
            {status === "completed" && (
              <Link href={`/report/${sessionId}`}>
                <Button className="gap-2">
                  Open report <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
            <Link href="/interview/new">
              <Button variant="secondary">New session</Button>
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  // ---------------------------------------------------------------- ready
  if (status === "ready") {
    const competencies = plan?.competencies ?? [];
    return (
      <AppShell>
        <PageHeader
          eyebrow="Interview · ready"
          title="Your interviewer is briefed"
          description="Read the plan, then put on headphones if you can. The interviewer speaks each question aloud and listens for your answer."
          actions={<StatusPill status="ready" />}
        />
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            <section className="panel p-6">
              <SectionLabel className="mb-2">Role context</SectionLabel>
              <p className="text-[13.5px] leading-relaxed text-white/85">{plan?.roleSummary ?? "No role summary was produced."}</p>
              {plan?.interviewStrategy && (
                <>
                  <SectionLabel className="mb-2 mt-5">Strategy</SectionLabel>
                  <p className="text-[13px] leading-relaxed text-muted-foreground">{plan.interviewStrategy}</p>
                </>
              )}
            </section>

            <section className="panel p-6">
              <div className="mb-3 flex items-center justify-between">
                <SectionLabel>Coverage plan · {competencies.length} objectives</SectionLabel>
                <span className="font-mono text-[10px] text-muted-foreground">{formatClock(plan?.timeBudget.totalSeconds ?? data.session.durationSeconds)}</span>
              </div>
              <ul className="space-y-2">
                {competencies.map(competency => (
                  <li key={competency.id} className="rounded-[5px] border border-white/[0.07] px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] text-white">
                        <span className="mr-2 font-mono text-[10px] text-[color:var(--signal)]">P{competency.priority}</span>
                        {competency.name}
                      </span>
                      <StatusPill status={competency.evidenceStatus} />
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{competency.objective}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
            <div className="panel p-6">
              <div className="mb-3 flex items-center gap-2">
                <Mic className="h-4 w-4 text-[color:var(--signal)]" />
                <span className="text-[13px] text-white">Before you begin</span>
              </div>
              <ul className="space-y-2 text-[12px] leading-relaxed text-muted-foreground">
                <li>• Allow microphone access when the browser asks.</li>
                <li>• Answer in your own words; the interviewer adapts follow-ups to what you say.</li>
                <li>• Recording stops automatically after about two seconds of silence.</li>
                <li>• If the microphone misbehaves, switch to typing — it is the same session.</li>
              </ul>
              {lastError && <div className="mt-4"><ErrorNote>{lastError}</ErrorNote></div>}
              <Button
                className="mt-5 h-11 w-full gap-2 font-mono text-[11px] uppercase tracking-[0.14em]"
                disabled={start.isPending}
                onClick={() => start.mutate({ sessionId })}
              >
                {start.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {start.isPending ? "Starting…" : "Begin interview"}
              </Button>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  // ---------------------------------------------------------------- live
  const answeredCount = turns.filter(t => t.speaker === "candidate").length;
  const coveredCount = plan?.competencies.filter(c => c.covered).length ?? 0;
  const totalObjectives = plan?.competencies.length ?? 0;
  const lowTime = (remaining ?? 0) <= 120;

  return (
    <AppShell>
      <div className="mb-5 flex flex-col gap-3 border-b border-white/5 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="label-mono mb-1 flex items-center gap-2">
            <span className="rec-dot" /> Live interview
          </div>
          <h1 className="truncate text-xl font-semibold text-white">
            {data.job ? `${data.job.jobTitle} · ${data.job.companyName}` : "Interview in progress"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={cn(
              "code rounded-[5px] border px-3 py-1.5 text-lg tabular-nums",
              lowTime ? "border-[color:var(--danger)]/40 text-[color:var(--danger)]" : "border-white/10 text-white"
            )}
            aria-label="Time remaining"
          >
            {formatClock(remaining ?? data.session.durationSeconds)}
          </div>
          <Button variant="secondary" size="sm" className="gap-1.5" onClick={() => (speaker.enabled ? speaker.setEnabled(false) : speaker.setEnabled(true))}>
            {speaker.enabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {speaker.enabled ? "Voice on" : "Muted"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="gap-1.5"
            onClick={() => setPause.mutate({ sessionId, paused: !paused })}
            disabled={closing || setPause.isPending}
          >
            {setPause.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : paused ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Square className="h-3.5 w-3.5" />
            )}
            {paused ? "Resume" : "Pause"}
          </Button>
          {!confirmEnd ? (
            <Button variant="secondary" size="sm" className="gap-1.5 text-[color:var(--danger)]" onClick={() => setConfirmEnd(true)} disabled={closing}>
              <PhoneOff className="h-3.5 w-3.5" /> End
            </Button>
          ) : (
            <span className="flex items-center gap-1.5">
              <Button size="sm" className="gap-1.5" disabled={end.isPending} onClick={() => end.mutate({ sessionId })}>
                {end.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} End & get report
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmEnd(false)}>
                Keep going
              </Button>
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* transcript + answer console */}
        <div className="space-y-4">
          <div ref={transcriptRef} className="panel max-h-[46vh] min-h-[240px] space-y-4 overflow-y-auto p-5">
            {turns.length === 0 && <p className="text-sm text-muted-foreground">Waiting for the opening question…</p>}
            {turns.map(turn => {
              const isInterviewer = turn.speaker === "interviewer";
              return (
                <div key={turn.id} className={cn("flex gap-3", isInterviewer ? "" : "flex-row-reverse")}>
                  <div
                    className={cn(
                      "mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]",
                      isInterviewer
                        ? "border-[color:var(--signal)]/30 bg-[color:var(--signal)]/10 text-[color:var(--signal)]"
                        : "border-white/15 bg-white/[0.04] text-white/70"
                    )}
                  >
                    {isInterviewer ? "IQ" : "YOU"}
                  </div>
                  <div className={cn("max-w-[85%] rounded-[6px] border px-3.5 py-2.5", isInterviewer ? "border-white/[0.07] bg-white/[0.02]" : "border-[color:var(--signal)]/20 bg-[color:var(--signal)]/[0.05]")}>
                    <div className="label-mono mb-1">
                      {isInterviewer ? (turn.turnType === "clarification" ? "Clarified" : "Interviewer") : "You"}
                      {turn.answerDurationMs ? ` · ${Math.round(turn.answerDurationMs / 1000)}s` : ""}
                    </div>
                    <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-white/90">{turn.text}</p>
                  </div>
                </div>
              );
            })}
            {pendingAnswer && (
              <div className="flex flex-row-reverse gap-3 opacity-70">
                <div className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] font-mono text-[10px] text-white/70">
                  YOU
                </div>
                <div className="max-w-[85%] rounded-[6px] border border-[color:var(--signal)]/20 bg-[color:var(--signal)]/[0.05] px-3.5 py-2.5">
                  <div className="label-mono mb-1 flex items-center gap-1.5">
                    <Loader2 className="h-3 w-3 animate-spin" /> Assessing your answer
                  </div>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-white/90">{pendingAnswer}</p>
                </div>
              </div>
            )}
          </div>

          <div className="panel p-5">
            {closing ? (
              <div className="flex flex-col items-start gap-3 py-3">
                <div className="flex items-center gap-2 text-[15px] text-white">
                  <CheckCircle2 className="h-4 w-4 text-[color:var(--ok)]" /> That is a wrap — thank you.
                </div>
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  Your answers are being scored against the rubric. The report takes a few seconds to assemble.
                </p>
                <Link href={`/report/${sessionId}`}>
                  <Button className="gap-2">
                    Open report <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            ) : paused ? (
              <div className="flex flex-col items-start gap-3 py-2">
                <div className="text-[15px] text-white">Interview paused</div>
                <p className="text-[13px] text-muted-foreground">The clock is stopped. Resume when you are ready.</p>
                <Button onClick={() => setPause.mutate({ sessionId, paused: false })} disabled={setPause.isPending} className="gap-2">
                  {setPause.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Resume interview
                </Button>
              </div>
            ) : recorder.recording ? (
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[13px] text-white">
                    <span className="rec-dot" /> Listening…
                    <span className="code text-muted-foreground">{formatClock(recorder.seconds)}</span>
                  </div>
                  <Button variant="secondary" size="sm" className="gap-1.5" onClick={finishRecording}>
                    <Square className="h-3.5 w-3.5" /> Stop & transcribe
                  </Button>
                </div>
                <div className="mt-4 flex h-16 items-center gap-[3px]">
                  {Array.from({ length: 48 }).map((_, index) => {
                    const jitter = Math.sin(index * 1.3 + recorder.seconds) * 0.5 + 0.5;
                    const height = 12 + recorder.level * 70 * (0.4 + jitter);
                    return (
                      <span
                        key={index}
                        className="flex-1 rounded-full bg-[color:var(--signal)]/70 transition-[height] duration-100"
                        style={{ height: `${Math.max(8, Math.min(100, height))}%` }}
                      />
                    );
                  })}
                </div>
                <p className="mt-2 text-[11.5px] text-muted-foreground">
                  It stops automatically after about two seconds of silence. Speak naturally.
                </p>
                {recorder.error && <div className="mt-2"><ErrorNote>{recorder.error}</ErrorNote></div>}
              </div>
            ) : transcribing ? (
              <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-[color:var(--signal)]" /> Transcribing your answer…
              </div>
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <SectionLabel>{draft ? "Review and send" : "Your answer"}</SectionLabel>
                  {!draft && (
                    <button
                      className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground hover:text-white"
                      onClick={() => setTextMode(value => !value)}
                    >
                      {textMode ? "Use microphone" : "Type instead"}
                    </button>
                  )}
                </div>
                <textarea
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  onKeyDown={event => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") sendAnswer();
                  }}
                  rows={4}
                  placeholder={textMode ? "Type your answer as you would say it…" : "Press Answer, then speak. Your words appear here for review."}
                  className="w-full resize-none rounded-[5px] border border-white/10 bg-black/30 px-3 py-2.5 text-[13px] leading-relaxed text-white outline-none placeholder:text-white/25 focus:border-[color:var(--signal)]/40"
                />
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {!textMode && !draft && (
                      <Button onClick={beginRecording} disabled={busy} className="gap-2">
                        <Mic className="h-4 w-4" /> Answer
                      </Button>
                    )}
                    {textMode && !draft && (
                      <Button onClick={() => setTextMode(false)} variant="secondary" className="gap-2">
                        <Mic className="h-4 w-4" /> Switch to voice
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => currentQuestion && speaker.speak(currentQuestion)}>
                      <Repeat2 className="h-3.5 w-3.5" /> Repeat question
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5"
                      disabled={clarify.isPending || busy}
                      onClick={() => clarify.mutate({ sessionId })}
                    >
                      {clarify.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <HelpCircle className="h-3.5 w-3.5" />}
                      Ask to rephrase
                    </Button>
                  </div>
                  <Button onClick={sendAnswer} disabled={draft.trim().length < 2 || busy} className="gap-2">
                    {submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Send answer
                  </Button>
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {draft ? `${draft.trim().split(/\s+/).filter(Boolean).length} words · ⌘/Ctrl + Enter to send` : "Answer naturally — two or three sentences is fine; the interviewer will follow up."}
                </p>
                {lastError && <div className="mt-3"><ErrorNote>{lastError}</ErrorNote></div>}
              </div>
            )}
          </div>
        </div>

        {/* side rail */}
        <div className="space-y-4">
          <div className="panel p-5">
            <SectionLabel className="mb-2">Current question</SectionLabel>
            <p className="text-[13px] leading-relaxed text-white/85">{currentQuestion || "—"}</p>
            <div className="mt-3 flex gap-1.5">
              <StatusPill status="live" />
              <span className="font-mono text-[10px] text-muted-foreground">{answeredCount} answers</span>
            </div>
          </div>

          <div className="panel p-5">
            <div className="mb-2 flex items-center justify-between">
              <SectionLabel>Coverage</SectionLabel>
              <span className="code text-[11px] text-muted-foreground">
                {coveredCount}/{totalObjectives}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-[color:var(--signal)] transition-all duration-700"
                style={{ width: `${totalObjectives ? (coveredCount / totalObjectives) * 100 : 0}%` }}
              />
            </div>
            <ul className="mt-3 space-y-1.5">
              {(plan?.competencies ?? []).slice(0, 7).map(competency => (
                <li key={competency.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className={competency.covered ? "text-white/80" : "text-muted-foreground"}>
                    {competency.covered ? "●" : "○"} {competency.name}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {competency.askedCount}/{competency.targetQuestions}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel p-5">
            <SectionLabel className="mb-2">Delivery tip</SectionLabel>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Structure answers as <span className="text-white/80">situation → action → result</span>, quantify outcomes, and name the
              trade-off you chose. Specifics give the assessor evidence to cite.
            </p>
            <Link href="/history" className="mt-3 inline-flex items-center gap-1 text-[11px] text-[color:var(--signal)]">
              Past sessions <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
