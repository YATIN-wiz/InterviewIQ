import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { Mic, RotateCw } from "lucide-react";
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
        <LoadingBlock label="Loading role" />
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
  const parsed = data.parsedProfile as { roleSummary?: string; senioritySignal?: string; responsibilities?: string[]; interviewPriorities?: string[] } | null;
  const present = data.competencies.filter(c => c.evidenceStatus === "present").length;
  const partial = data.competencies.filter(c => c.evidenceStatus === "partial").length;

  return (
    <AppShell>
      <PageHeader
        eyebrow="Role intelligence"
        title={`${data.jobTitle} · ${data.companyName}`}
        description={parsed?.roleSummary || "Competencies extracted from the supplied job description."}
        actions={
          <>
            <Button variant="ghost" size="sm" className="gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em]" onClick={() => reparse.mutate({ jobId })} disabled={reparse.isPending}>
              <RotateCw className={`h-3 w-3 ${reparse.isPending ? "animate-spin" : ""}`} /> {reparse.isPending ? "Re-analyzing" : "Re-analyze"}
            </Button>
            <Link href={`/interview/new?job=${jobId}`}>
              <Button size="sm" className="gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                <Mic className="h-3 w-3" /> Prepare interview
              </Button>
            </Link>
          </>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ["Competencies", String(data.competencies.length)],
          ["Evidence found", String(present)],
          ["Partial evidence", String(partial)],
          ["Seniority", data.seniority],
        ].map(([k, v]) => (
          <div key={k} className="panel px-4 py-3">
            <div className="label-mono">{k}</div>
            <div className="code mt-1 text-lg capitalize text-white">{v}</div>
          </div>
        ))}
      </div>

      {data.parseStatus === "failed" && (
        <div className="mb-5 rounded-md border border-[color:var(--danger)]/30 bg-[color:var(--danger)]/[0.06] p-3 text-[12px] text-[color:var(--danger)]">
          {data.parseError ?? "Job analysis failed."}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <SectionLabel>Competencies · priority 1 is most important</SectionLabel>
            <span className="font-mono text-[10px] text-muted-foreground">parser {data.parserVersion ?? "—"}</span>
          </div>
          <div className="panel divide-y divide-white/[0.05]">
            {data.competencies.map(competency => (
              <div key={competency.id} className="px-4 py-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-[3px] border border-white/10 bg-white/[0.03] font-mono text-[10px] text-white/70">
                        {competency.priority}
                      </span>
                      <span className="text-[13.5px] text-white">{competency.name}</span>
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted-foreground">
                        {competency.category} · {competency.expectedDepth}
                      </span>
                    </div>
                    {competency.evidenceExcerpt ? (
                      <p className="mt-1.5 border-l border-white/10 pl-2 text-[11.5px] leading-relaxed text-white/45">
                        “{competency.evidenceExcerpt}”
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[11px] italic text-white/30">General role expectation — no JD excerpt.</p>
                    )}
                    {competency.evidenceSummary && (
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                        <span className="label-mono mr-1.5 !text-[9px]">Your evidence</span>
                        {competency.evidenceSummary}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <StatusPill status={competency.evidenceStatus} />
                    <Select value={String(competency.priority)} onValueChange={value => setPriority.mutate({ competencyId: competency.id, priority: Number(value) })}>
                      <SelectTrigger className="h-6 w-[92px] border-white/10 font-mono text-[10px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[1, 2, 3, 4, 5].map(p => (
                          <SelectItem key={p} value={String(p)}>
                            priority {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          {parsed?.interviewPriorities?.length ? (
            <div className="panel p-4">
              <SectionLabel className="mb-2">Likely interview focus</SectionLabel>
              <ul className="space-y-1.5">
                {parsed.interviewPriorities.map(item => (
                  <li key={item} className="text-[12px] leading-relaxed text-muted-foreground">
                    <span className="mr-2 text-[color:var(--signal)]">›</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="panel p-4">
            <SectionLabel className="mb-2">Original job description</SectionLabel>
            <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-muted-foreground scroll-thin">
              {data.jobDescription}
            </pre>
            <p className="mt-3 border-t border-white/[0.06] pt-2 font-mono text-[9.5px] uppercase tracking-[0.1em] text-white/30">
              JD hash {data.descriptionHash.slice(0, 12)}…
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
