import { AppShell } from "@/components/AppShell";
import { ErrorNote, Meter, PageHeader, SectionLabel } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useRecorder } from "@/hooks/useRecorder";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Target,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useSearch } from "wouter";
import { toast } from "sonner";

type DrillMode = "technical" | "behavioral_star" | "gap_defense" | "system_design";

type DrillPrompt = {
  question: string;
  mode: DrillMode;
  focusArea: string;
  whyItMatters: string;
  checkpoints: string[];
  targetSeconds: number;
};

type DrillFeedback = {
  overallScore: number;
  verdict: "ready" | "almost_there" | "needs_work";
  rubric: Array<{ criterion: string; score: number; note: string }>;
  starBreakdown: {
    situation: string | null;
    task: string | null;
    action: string | null;
    result: string | null;
  };
  strengths: string[];
  missedCheckpoints: string[];
  upgradedAnswer: string;
  followUpChallenge: string;
};

type DrillHistoryItem = {
  id: string;
  mode: DrillMode;
  focusArea: string;
  question: string;
  score: number;
  verdict: DrillFeedback["verdict"];
  createdAt: string;
};

const MODES: Array<{ value: DrillMode; label: string; hint: string }> = [
  { value: "technical", label: "Technical", hint: "Concepts & implementation" },
  { value: "behavioral_star", label: "STAR Behavioral", hint: "Situation · Task · Action · Result" },
  { value: "gap_defense", label: "Gap Defense", hint: "Handle thin resume areas honestly" },
  { value: "system_design", label: "System Design", hint: "Scale, bottlenecks & trade-offs" },
];

const HISTORY_KEY = "interviewiq:training-history";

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

export default function Training() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const initialMode = (params.get("mode") as DrillMode | null) ?? "technical";
  const initialTopic = params.get("topic") ?? "";
  const initialJob = params.get("job") ?? "";

  const jobsQuery = trpc.jobs.list.useQuery();
  const readyJobs = (jobsQuery.data ?? []).filter(j => j.parseStatus === "succeeded");

  const [mode, setMode] = useState<DrillMode>(
    MODES.some(m => m.value === initialMode) ? initialMode : "technical"
  );
  const [topic, setTopic] = useState(initialTopic);
  const [jobProfileId, setJobProfileId] = useState(initialJob || "none");
  const [drill, setDrill] = useState<DrillPrompt | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [answerText, setAnswerText] = useState("");
  const [feedback, setFeedback] = useState<DrillFeedback | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [history, setHistory] = useState<DrillHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? (JSON.parse(raw) as DrillHistoryItem[]) : [];
    } catch {
      return [];
    }
  });

  const recorder = useRecorder({ onAutoStop: () => undefined });

  const generate = trpc.training.generate.useMutation({
    onSuccess: data => {
      setDrill(data);
      setFeedback(null);
      setAnswerText("");
      setShowHints(false);
    },
    onError: error => toast.error(error.message),
  });

  const transcribe = trpc.training.transcribe.useMutation({
    onSuccess: data => {
      setAnswerText(prev => (prev.trim() ? `${prev.trim()} ${data.text}` : data.text));
      setTranscribing(false);
    },
    onError: error => {
      setTranscribing(false);
      toast.error(error.message);
    },
  });

  const evaluate = trpc.training.evaluate.useMutation({
    onSuccess: data => {
      setFeedback(data);
      if (drill) {
        const entry: DrillHistoryItem = {
          id: `${Date.now()}`,
          mode: drill.mode,
          focusArea: drill.focusArea,
          question: drill.question,
          score: data.overallScore,
          verdict: data.verdict,
          createdAt: new Date().toISOString(),
        };
        const next = [entry, ...history].slice(0, 8);
        setHistory(next);
        try {
          localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
    },
    onError: error => toast.error(error.message),
  });

  useEffect(() => {
    if (initialTopic && !drill && !generate.isPending) {
      generate.mutate({
        mode,
        topic: initialTopic,
        jobProfileId: initialJob || undefined,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = (customTopic?: string) => {
    generate.mutate({
      mode,
      topic: (customTopic ?? topic).trim() || undefined,
      jobProfileId: jobProfileId !== "none" ? jobProfileId : undefined,
    });
  };

  const toggleRecording = async () => {
    if (recorder.recording) {
      const res = await recorder.stopAndGet();
      if (!res.blob || res.blob.size < 1000) {
        toast.message("Recording was too short");
        return;
      }
      setTranscribing(true);
      try {
        const audioBase64 = await blobToBase64(res.blob);
        transcribe.mutate({ audioBase64, mimeType: res.mimeType.split(";")[0] || "audio/webm" });
      } catch {
        setTranscribing(false);
      }
    } else {
      try {
        await recorder.start();
      } catch {
        toast.error("Microphone unavailable — type your answer below.");
      }
    }
  };

  const submitEvaluation = () => {
    if (!drill || answerText.trim().length < 5) {
      toast.error("Provide a full answer before evaluating.");
      return;
    }
    evaluate.mutate({
      mode: drill.mode,
      question: drill.question,
      focusArea: drill.focusArea,
      checkpoints: drill.checkpoints,
      answerText: answerText.trim(),
    });
  };

  const wordCount = answerText.trim() ? answerText.trim().split(/\s+/).length : 0;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Practice studio"
        title="Answer Training Studio"
        description="Sharpen individual answers with instant rubric grading, STAR structure checks, and a grounded rewrite of your own response — by voice or text."
      />

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-6">
          {/* Drill Configuration */}
          <div className="panel p-5">
            <SectionLabel className="mb-3">1. Choose drill mode</SectionLabel>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {MODES.map(item => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setMode(item.value)}
                  className={cn(
                    "rounded-xl border px-3.5 py-3 text-left transition-all",
                    mode === item.value
                      ? "border-[#ff5a1f]/55 bg-[#ff5a1f]/14 ring-1 ring-orange-200"
                      : "border-white/10 bg-white/[0.025] hover:border-white/15 hover:bg-white/[0.04]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-white">{item.label}</span>
                    {mode === item.value && <span className="h-2 w-2 rounded-full bg-[#ff5a1f]" />}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">{item.hint}</div>
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1.2fr_auto] sm:items-end">
              <div>
                <SectionLabel className="mb-1.5">Role context (optional)</SectionLabel>
                <Select value={jobProfileId} onValueChange={setJobProfileId}>
                  <SelectTrigger className="w-full rounded-xl border-white/10 bg-white/[0.03]">
                    <SelectValue placeholder="General" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">General / profile only</SelectItem>
                    {readyJobs.map(j => (
                      <SelectItem key={j.id} value={j.id}>
                        {j.jobTitle} · {j.companyName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <SectionLabel className="mb-1.5">Topic or question seed (optional)</SectionLabel>
                <Input
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                  placeholder="e.g. Kafka outbox, conflict with PM, Redis caching"
                  className="rounded-xl border-white/10 bg-white/[0.03]"
                />
              </div>
              <Button onClick={() => handleGenerate()} disabled={generate.isPending} className="h-9 gap-2 rounded-xl px-4">
                {generate.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                {generate.isPending ? "Generating…" : "Generate drill"}
              </Button>
            </div>
            {generate.error && (
              <div className="mt-3">
                <ErrorNote>{generate.error.message}</ErrorNote>
              </div>
            )}
          </div>

          {!drill && !generate.isPending && (
            <div className="panel flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-bold text-white">Ready to practice one question?</h3>
                <p className="mt-1 max-w-lg text-xs leading-relaxed text-zinc-400">
                  Pick a mode above (like STAR Behavioral or Technical), optionally enter a topic, and click{" "}
                  <span className="font-semibold text-zinc-100">Generate drill</span> to begin.
                </p>
              </div>
              <Button variant="outline" onClick={() => handleGenerate()} className="shrink-0 gap-1.5 rounded-full px-4">
                <Zap className="h-3.5 w-3.5 text-[#ff7a45]" /> Quick start
              </Button>
            </div>
          )}

          {/* Active Drill Card */}
          {drill && (
            <div className="panel space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#ff5a1f]/35 bg-[#ff5a1f]/12 px-3 py-0.5 text-xs font-semibold text-[#ff8a5c]">
                    {drill.focusArea}
                  </span>
                  <span className="text-xs text-zinc-400">Target ~{Math.round(drill.targetSeconds / 60)} min</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHints(v => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
                >
                  {showHints ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showHints ? "Hide checkpoints" : "Show checkpoints"}
                </button>
              </div>

              <div>
                <h2 className="text-lg font-bold leading-snug text-white">{drill.question}</h2>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300">{drill.whyItMatters}</p>
              </div>

              {showHints && drill.checkpoints.length > 0 && (
                <div className="panel-quiet p-3.5">
                  <SectionLabel className="mb-2">What a strong answer covers</SectionLabel>
                  <ul className="space-y-1">
                    {drill.checkpoints.map((cp, i) => (
                      <li key={i} className="text-xs text-zinc-200">
                        <span className="mr-2 font-bold text-[#ff7a45]">›</span>
                        {cp}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <SectionLabel>Your practice answer</SectionLabel>
                  <span className="code text-xs text-zinc-400">{wordCount} words</span>
                </div>
                <Textarea
                  value={answerText}
                  onChange={e => setAnswerText(e.target.value)}
                  rows={5}
                  placeholder="Speak using the microphone button or type your response here…"
                  className="rounded-xl border-white/10 bg-white/[0.03] text-sm"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={recorder.recording ? "destructive" : "outline"}
                      size="sm"
                      onClick={toggleRecording}
                      disabled={transcribing || evaluate.isPending}
                      className="gap-1.5 rounded-full text-xs"
                    >
                      {transcribing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Transcribing…
                        </>
                      ) : recorder.recording ? (
                        <>
                          <Square className="h-3.5 w-3.5" /> Stop ({recorder.seconds}s)
                        </>
                      ) : (
                        <>
                          <Mic className="h-3.5 w-3.5 text-[#ff7a45]" /> Record voice
                        </>
                      )}
                    </Button>
                    {feedback && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setFeedback(null);
                          setAnswerText("");
                        }}
                        className="gap-1.5 rounded-full text-xs"
                      >
                        <RefreshCw className="h-3 w-3" /> Retry question
                      </Button>
                    )}
                  </div>
                  <Button
                    onClick={submitEvaluation}
                    disabled={evaluate.isPending || answerText.trim().length < 5}
                    className="gap-1.5 rounded-full px-4"
                  >
                    {evaluate.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Coaching…
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" /> Grade my answer
                      </>
                    )}
                  </Button>
                </div>
                {evaluate.error && <ErrorNote>{evaluate.error.message}</ErrorNote>}
              </div>
            </div>
          )}

          {/* Feedback Panel */}
          {feedback && (
            <div className="panel space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <SectionLabel>Coach assessment</SectionLabel>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="code text-3xl font-bold text-white">{feedback.overallScore.toFixed(1)}</span>
                    <span className="text-xs font-medium text-zinc-400">/ 5.0</span>
                  </div>
                </div>
                <span
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-bold capitalize",
                    feedback.verdict === "ready"
                      ? "border-emerald-400/30 bg-emerald-400/12 text-emerald-300"
                      : feedback.verdict === "almost_there"
                        ? "border-[#ff5a1f]/35 bg-[#ff5a1f]/12 text-[#ff8a5c]"
                        : "border-amber-400/30 bg-amber-500/12 text-amber-300"
                  )}
                >
                  {feedback.verdict.replace("_", " ")}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {feedback.rubric.map(r => (
                  <div key={r.criterion} className="panel-quiet p-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-bold text-white">{r.criterion}</span>
                      <span className="code text-xs font-bold text-[#ff7a45]">{r.score} / 5</span>
                    </div>
                    <Meter value={r.score} className="my-2" />
                    <p className="text-xs leading-relaxed text-zinc-300">{r.note}</p>
                  </div>
                ))}
              </div>

              {(feedback.starBreakdown.situation ||
                feedback.starBreakdown.task ||
                feedback.starBreakdown.action ||
                feedback.starBreakdown.result) && (
                <div>
                  <SectionLabel className="mb-2">STAR structure check</SectionLabel>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(["situation", "task", "action", "result"] as const).map(part => {
                      const val = feedback.starBreakdown[part];
                      return (
                        <div key={part} className="panel-quiet p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold capitalize text-zinc-100">{part}</span>
                            <span className={cn("text-[11px] font-semibold", val ? "text-emerald-400" : "text-amber-400")}>
                              {val ? "Present" : "Missing"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                            {val ?? "Not clearly articulated in this attempt."}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.08] p-3.5">
                  <SectionLabel className="mb-2 !text-emerald-300">What landed</SectionLabel>
                  <ul className="space-y-1.5 text-xs text-zinc-200">
                    {feedback.strengths.map((s, i) => (
                      <li key={i} className="flex gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.08] p-3.5">
                  <SectionLabel className="mb-2 !text-amber-300">Add on next attempt</SectionLabel>
                  <ul className="space-y-1.5 text-xs text-zinc-200">
                    {feedback.missedCheckpoints.map((m, i) => (
                      <li key={i} className="flex gap-2">
                        <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>{m}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="rounded-xl border border-[#ff5a1f]/30 bg-[#ff5a1f]/10 p-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-[#ff8a5c]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <SectionLabel className="!text-[#ff8a5c]">Upgraded answer (using your facts)</SectionLabel>
                </div>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-zinc-100">{feedback.upgradedAnswer}</p>
              </div>

              {feedback.followUpChallenge && (
                <div className="panel-quiet flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <SectionLabel className="mb-1">Likely follow-up challenge</SectionLabel>
                    <p className="text-xs font-medium text-zinc-100">{feedback.followUpChallenge}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleGenerate(feedback.followUpChallenge)} className="shrink-0 rounded-full text-xs">
                    Drill follow-up
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right rail: Recent drills */}
        <div className="space-y-5">
          <div className="panel p-5">
            <div className="mb-3 flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-emerald-400" />
              <SectionLabel>Recent drill log</SectionLabel>
            </div>
            {history.length === 0 ? (
              <p className="text-xs leading-relaxed text-zinc-400">
                Generate a drill and submit your first answer to track your progress across attempts.
              </p>
            ) : (
              <div className="space-y-2.5">
                {history.map(item => (
                  <div key={item.id} className="panel-quiet p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold capitalize text-[#ff7a45]">
                        {item.mode.replace("_", " ")}
                      </span>
                      <span className="code text-xs font-bold text-white">{item.score.toFixed(1)} / 5</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-200">{item.question}</p>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[11px] text-zinc-400">{item.focusArea}</span>
                      <button
                        type="button"
                        onClick={() => handleGenerate(item.question)}
                        className="text-[11px] font-semibold text-[#ff7a45] hover:underline"
                      >
                        Re-drill
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel p-5">
            <SectionLabel className="mb-2">How to use the studio</SectionLabel>
            <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
              <li>
                • <span className="font-semibold text-white">Gap Defense</span> turns missing resume signals into honest, high-trust interview stories.
              </li>
              <li>
                • <span className="font-semibold text-white">STAR Behavioral</span> checks whether Situation, Task, Action, and measurable Result are all clear.
              </li>
              <li>
                • <span className="font-semibold text-white">Retry loop</span> lets you iterate immediately after seeing missed checkpoints.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
