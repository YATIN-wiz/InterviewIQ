import { AppShell } from "@/components/AppShell";
import { ErrorNote, PageHeader, ReadinessRing, SectionLabel } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

const PRIORITY_TONE = {
  high: "border-rose-400/35 bg-rose-500/12 text-rose-300",
  medium: "border-amber-400/30 bg-amber-500/12 text-amber-300",
  low: "border-[#ff5a1f]/35 bg-[#ff5a1f]/12 text-[#ff8a5c]",
};

const GRADE_TONE: Record<string, string> = {
  "A+": "border-emerald-400/30 bg-emerald-400/12 text-emerald-300",
  A: "border-emerald-400/30 bg-emerald-400/12 text-emerald-300",
  B: "border-[#ff5a1f]/35 bg-[#ff5a1f]/12 text-[#ff8a5c]",
  C: "border-amber-400/30 bg-amber-500/12 text-amber-300",
  D: "border-rose-400/35 bg-rose-500/12 text-rose-300",
};

export default function AtsChecker() {
  const resumes = trpc.resumes.list.useQuery();
  const jobs = trpc.jobs.list.useQuery();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedResumeId, setSelectedResumeId] = useState("none");
  const [selectedJobId, setSelectedJobId] = useState("none");
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");

  const savedResumeText = trpc.ats.getResumeText.useQuery(
    { resumeId: selectedResumeId },
    { enabled: selectedResumeId !== "none" }
  );

  useEffect(() => {
    if (savedResumeText.data?.text) {
      setResumeText(savedResumeText.data.text);
    }
  }, [savedResumeText.data]);

  const handleSelectJob = (id: string) => {
    setSelectedJobId(id);
    if (id === "none") return;
    const found = (jobs.data ?? []).find(j => j.id === id);
    if (found) setJobDescription(found.jobDescription);
  };

  const extractFile = trpc.ats.extractFile.useMutation({
    onSuccess: res => {
      setSelectedResumeId("none");
      setResumeText(res.text);
      toast.success(`Extracted ${res.pageCount} page${res.pageCount === 1 ? "" : "s"} from file`);
    },
    onError: error => toast.error(error.message),
  });

  const analyze = trpc.ats.analyze.useMutation({
    onError: error => toast.error(error.message),
  });

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File must be 10 MB or smaller.");
      return;
    }
    const dataBase64 = await toBase64(file);
    extractFile.mutate({
      filename: file.name,
      mimeType:
        file.type ||
        (file.name.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      dataBase64,
    });
  };

  const runCheck = () => {
    if (resumeText.trim().length < 50) {
      toast.error("Paste your resume text or upload a PDF/DOCX first.");
      return;
    }
    analyze.mutate({
      resumeText: resumeText.trim(),
      jobProfileId: selectedJobId !== "none" ? selectedJobId : undefined,
      jobDescription: jobDescription.trim() || undefined,
    });
  };

  const result = analyze.data;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Instant ATS audit"
        title="ATS Score Checker"
        description="Check how well your resume parses and scores for keywords, quantified impact, structure, and clarity."
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Left: Inputs */}
        <div className="space-y-5">
          <div className="panel space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionLabel>1. Your resume</SectionLabel>
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="hidden"
                  onChange={e => {
                    void handleFileUpload(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={extractFile.isPending}
                  onClick={() => fileRef.current?.click()}
                  className="gap-1.5 rounded-full text-xs"
                >
                  {extractFile.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {extractFile.isPending ? "Reading…" : "Upload PDF/DOCX"}
                </Button>
              </div>
            </div>

            {(resumes.data?.length ?? 0) > 0 && (
              <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
                <SelectTrigger className="w-full rounded-xl border-white/10 bg-white/[0.03] text-xs">
                  <SelectValue placeholder="Or load a saved resume…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Paste or upload custom resume</SelectItem>
                  {(resumes.data ?? []).map(r => (
                    <SelectItem key={r.id} value={r.id}>
                      Load: {r.versionLabel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Textarea
              rows={9}
              value={resumeText}
              onChange={e => setResumeText(e.target.value)}
              placeholder="Paste your resume text here, or click Upload PDF/DOCX above…"
              className="rounded-xl border-white/10 bg-white/[0.03] text-xs leading-relaxed"
            />
          </div>

          <div className="panel space-y-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <SectionLabel>2. Target job description (optional)</SectionLabel>
              <span className="text-[11px] text-zinc-400">Improves keyword scoring</span>
            </div>

            {(jobs.data?.length ?? 0) > 0 && (
              <Select value={selectedJobId} onValueChange={handleSelectJob}>
                <SelectTrigger className="w-full rounded-xl border-white/10 bg-white/[0.03] text-xs">
                  <SelectValue placeholder="Or load a saved target role…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Paste custom job description</SelectItem>
                  {(jobs.data ?? []).map(j => (
                    <SelectItem key={j.id} value={j.id}>
                      Load: {j.jobTitle} · {j.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Textarea
              rows={6}
              value={jobDescription}
              onChange={e => setJobDescription(e.target.value)}
              placeholder="Paste the job description to match exact ATS keywords (or leave blank for a general ATS audit)…"
              className="rounded-xl border-white/10 bg-white/[0.03] text-xs leading-relaxed"
            />

            <Button
              onClick={runCheck}
              disabled={analyze.isPending || resumeText.trim().length < 50}
              className="w-full gap-2 rounded-xl py-2.5"
            >
              {analyze.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking ATS score…
                </>
              ) : (
                <>
                  <FileCheck2 className="h-4 w-4" /> Check ATS Score
                </>
              )}
            </Button>
            {analyze.error && <ErrorNote>{analyze.error.message}</ErrorNote>}
          </div>
        </div>

        {/* Right: Results */}
        <div className="space-y-5">
          {!result ? (
            <div className="panel flex h-full min-h-[340px] flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ff5a1f]/15 text-[#ff7a45]">
                <FileCheck2 className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-bold text-white">Instant ATS Breakdown</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
                Paste or upload a resume on the left and click <span className="font-semibold text-zinc-100">Check ATS Score</span> to get your
                0–100 score, keyword coverage, section audit, and concrete fixes.
              </p>
            </div>
          ) : (
            <>
              <div className="panel p-6">
                <div className="flex flex-wrap items-center justify-between gap-6">
                  <div className="flex items-center gap-5">
                    <ReadinessRing score={result.overallScore} label="ATS Score" size={96} />
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-lg font-bold text-white">ATS Readiness</span>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-xs font-bold",
                            GRADE_TONE[result.grade] ?? GRADE_TONE.B
                          )}
                        >
                          Grade {result.grade}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">
                        {result.stats.wordCount} words · ~{result.stats.estimatedPages} page · {result.stats.quantifiedBullets}/
                        {result.stats.bulletCount || 0} bullets quantified
                      </p>
                      {result.aiSummary && (
                        <p className="mt-2.5 flex items-start gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/12 p-2.5 text-xs leading-relaxed text-zinc-200">
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                          <span>{result.aiSummary}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4 Breakdown Bars */}
                <div className="mt-6 grid gap-3.5 sm:grid-cols-2">
                  {[
                    ["Keyword match (40%)", result.breakdown.keywordScore],
                    ["Quantified impact (25%)", result.breakdown.impactScore],
                    ["Structure & sections (20%)", result.breakdown.structureScore],
                    ["Action verbs & clarity (15%)", result.breakdown.clarityScore],
                  ].map(([label, score]) => (
                    <div key={String(label)} className="panel-quiet p-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-200">{label}</span>
                        <span className="code font-bold text-white">{score}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-500",
                            Number(score) >= 75
                              ? "bg-emerald-400"
                              : Number(score) >= 50
                                ? "bg-[#ff5a1f]"
                                : "bg-amber-500"
                          )}
                          style={{ width: `${score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section & Contact Checklist */}
              <div className="panel p-5">
                <SectionLabel className="mb-3">Parseability &amp; sections detected</SectionLabel>
                <div className="flex flex-wrap gap-2">
                  {result.sectionsFound.map(s => (
                    <span
                      key={s.name}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                        s.found
                          ? "border-emerald-400/30 bg-emerald-400/12 text-emerald-300"
                          : "border-white/10 bg-white/[0.03] text-zinc-400"
                      )}
                    >
                      {s.found ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5" />}
                      {s.name}
                    </span>
                  ))}
                  {[
                    ["Email", result.contactSignals.email],
                    ["Phone", result.contactSignals.phone],
                    ["Links (GitHub/LinkedIn)", result.contactSignals.links],
                  ].map(([label, ok]) => (
                    <span
                      key={String(label)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                        ok
                          ? "border-[#ff5a1f]/35 bg-[#ff5a1f]/12 text-[#ff8a5c]"
                          : "border-amber-400/30 bg-amber-500/12 text-amber-300"
                      )}
                    >
                      {ok ? <CheckCircle2 className="h-3.5 w-3.5 text-[#ff7a45]" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Keywords */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="panel p-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <SectionLabel className="!text-emerald-300">Matched keywords</SectionLabel>
                    <span className="code text-xs font-semibold text-zinc-400">{result.matchedKeywords.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.matchedKeywords.length > 0 ? (
                      result.matchedKeywords.map(kw => (
                        <span
                          key={kw}
                          className="rounded-full border border-emerald-400/30 bg-emerald-400/12 px-2.5 py-0.5 text-xs font-medium text-emerald-200"
                        >
                          {kw}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-400">No strong keyword matches detected.</span>
                    )}
                  </div>
                </div>

                <div className="panel p-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <SectionLabel className="!text-amber-300">Missing JD keywords</SectionLabel>
                    <span className="code text-xs font-semibold text-zinc-400">{result.missingKeywords.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.missingKeywords.length > 0 ? (
                      result.missingKeywords.map(kw => (
                        <span
                          key={kw}
                          className="rounded-full border border-amber-400/30 bg-amber-500/12 px-2.5 py-0.5 text-xs font-medium text-amber-200"
                        >
                          {kw}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-400">
                        {jobDescription.trim()
                          ? "Strong coverage of extracted JD keywords."
                          : "Add a target job description to detect missing role keywords."}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Top Fixes */}
              <div className="panel p-5">
                <SectionLabel className="mb-3">Top fixes to boost your score</SectionLabel>
                {result.topFixes.length === 0 ? (
                  <p className="text-sm font-medium text-emerald-300">Looking great — no major ATS issues flagged.</p>
                ) : (
                  <div className="space-y-2.5">
                    {result.topFixes.map((fix, idx) => (
                      <div key={idx} className="panel-quiet p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white">{fix.title}</span>
                          <span
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10.5px] font-bold capitalize",
                              PRIORITY_TONE[fix.priority]
                            )}
                          >
                            {fix.priority}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-zinc-300">{fix.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
                {result.weakPhrases.length > 0 && (
                  <p className="mt-3 text-xs font-medium text-amber-300">
                    Clichés / passive phrases detected: {result.weakPhrases.join(", ")}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
