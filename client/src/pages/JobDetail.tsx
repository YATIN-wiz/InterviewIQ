import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CompanyLogo } from "@/pages/JobBoard";
import { trpc } from "@/lib/trpc";
import { ArrowLeft, CheckCircle2, Dumbbell, Layers, Mic, RotateCw, ScanSearch, Sparkles } from "lucide-react";
import { Link, useRoute } from "wouter";
import { toast } from "sonner";

export default function JobDetail() {
  const [, params] = useRoute("/jobs/:id");
  const jobId = params?.id ?? "";
  const utils = trpc.useUtils();
  const job = trpc.jobs.get.useQuery({ jobId }, { enabled: !!jobId });

  const reparse = trpc.jobs.reparse.useMutation({
    onSuccess: result => {
      utils.jobs.get.invalidate({ jobId });
      utils.jobs.list.invalidate();
      if (result.status === "failed") toast.error(result.error ?? "Re-analysis failed");
      else toast.success("Competencies refreshed");
    },
    onError: e => toast.error(e.message),
  });
  const setPriority = trpc.jobs.updateCompetency.useMutation({
    onSuccess: () => utils.jobs.get.invalidate({ jobId }),
    onError: e => toast.error(e.message),
  });

  if (job.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading saved role" />
      </AppShell>
    );
  }
  if (job.error || !job.data) {
    return (
      <AppShell>
        <ErrorNote>{job.error?.message ?? "Job profile not found."}</ErrorNote>
      </AppShell>
    );
  }

  const data = job.data;
  const parsed = data.parsedProfile as {
    roleSummary?: string;
    senioritySignal?: string;
    responsibilities?: string[];
    interviewPriorities?: string[];
  } | null;
  const present = data.competencies.filter(c => c.evidenceStatus === "present").length;
  const partial = data.competencies.filter(c => c.evidenceStatus === "partial").length;
  const coverage = data.competencies.length
    ? Math.round(((present + partial * 0.5) / data.competencies.length) * 100)
    : 0;

  return (
    <AppShell>
      <div className="mb-3">
        <Link href="/jobs" className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 transition-colors hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to saved roles
        </Link>
      </div>

      <PageHeader
        eyebrow={data.companyName}
        title={data.jobTitle}
        description={parsed?.roleSummary || "Key competencies extracted from the job description and matched against your experience."}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 rounded-full"
              onClick={() => reparse.mutate({ jobId })}
              disabled={reparse.isPending}
            >
              <RotateCw className={`h-3.5 w-3.5 ${reparse.isPending ? "animate-spin" : ""}`} />
              {reparse.isPending ? "Refreshing…" : "Refresh"}
            </Button>
            <Link href={`/readiness?job=${jobId}`}>
              <Button variant="outline" size="sm" className="gap-1.5 rounded-full px-3.5">
                <ScanSearch className="h-3.5 w-3.5 text-[#ff7a45]" /> Screen resume
              </Button>
            </Link>
            <Link href={`/interview/new?job=${jobId}`}>
              <Button size="sm" className="gap-1.5 rounded-full px-4">
                <Mic className="h-3.5 w-3.5" /> Start mock interview
              </Button>
            </Link>
          </>
        }
      />

      {/* Clean overview summary */}
      <div className="panel mb-6 grid grid-cols-2 divide-y divide-white/[0.07] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="flex items-center gap-3 px-5 py-4">
          <CompanyLogo name={data.companyName} />
          <div className="min-w-0">
            <div className="text-xs text-zinc-400">Company</div>
            <div className="truncate text-sm font-bold text-white">{data.companyName}</div>
            <div className="text-[11px] capitalize text-zinc-400">{data.seniority} level</div>
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <Layers className="h-3.5 w-3.5 text-[#ff7a45]" /> Competencies
          </div>
          <div className="code mt-1 text-2xl font-bold text-white">{data.competencies.length}</div>
          <div className="text-[11px] text-zinc-500">Extracted requirements</div>
        </div>
        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Matched
          </div>
          <div className="code mt-1 text-2xl font-bold text-white">
            {present}
            <span className="text-sm font-normal text-zinc-400"> + {partial} partial</span>
          </div>
          <div className="text-[11px] text-zinc-500">From your resume &amp; facts</div>
        </div>
        <div className="px-5 py-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Evidence coverage
          </div>
          <div className="code mt-1 text-2xl font-bold text-white">{coverage}%</div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#ff5a1f] to-emerald-400"
              style={{ width: `${Math.max(4, coverage)}%` }}
            />
          </div>
        </div>
      </div>

      {data.parseStatus === "failed" && <ErrorNote>{data.parseError ?? "Job analysis failed."}</ErrorNote>}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Extracted competencies</SectionLabel>
            <span className="text-xs text-zinc-400">Priority 1 carries highest interview weight</span>
          </div>

          <div className="space-y-3">
            {data.competencies.map(competency => (
              <div key={competency.id} className="panel p-4 transition-colors hover:border-white/20">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#ff5a1f]/15 text-xs font-bold text-[#ff8a5c]">
                        {competency.priority}
                      </span>
                      <span className="text-sm font-bold text-white">{competency.name}</span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium capitalize text-zinc-300">
                        {competency.category} · {competency.expectedDepth}
                      </span>
                    </div>

                    {competency.evidenceExcerpt && (
                      <p className="border-l-2 border-[#ff5a1f]/40 pl-3 text-xs leading-relaxed text-zinc-400">
                        “{competency.evidenceExcerpt}”
                      </p>
                    )}

                    {competency.evidenceSummary && (
                      <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-zinc-300">
                        <span className="font-semibold text-[#ff8a5c]">Your match: </span>
                        {competency.evidenceSummary}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <StatusPill status={competency.evidenceStatus} />
                    <Select
                      value={String(competency.priority)}
                      onValueChange={value => setPriority.mutate({ competencyId: competency.id, priority: Number(value) })}
                    >
                      <SelectTrigger className="h-7 w-[106px] rounded-full border-white/12 bg-white/[0.04] text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5].map(p => (
                          <SelectItem key={p} value={String(p)}>
                            Priority {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {competency.evidenceStatus !== "present" && (
                      <Link href={`/training?mode=gap_defense&topic=${encodeURIComponent(competency.name)}&job=${jobId}`}>
                        <Button size="sm" variant="ghost" className="h-7 gap-1.5 rounded-full px-2.5 text-xs font-semibold text-[#ff7a45] hover:bg-[#ff5a1f]/12">
                          <Dumbbell className="h-3 w-3" /> Practice gap
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-5">
          {parsed?.interviewPriorities?.length ? (
            <div className="panel p-5">
              <SectionLabel className="mb-3">Likely interview focus</SectionLabel>
              <ul className="space-y-2">
                {parsed.interviewPriorities.map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-xs leading-relaxed text-zinc-300">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff5a1f]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="panel p-5">
            <SectionLabel className="mb-3">Full job description</SectionLabel>
            <div className="max-h-[460px] overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-zinc-300 scroll-thin">
              {data.jobDescription}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
