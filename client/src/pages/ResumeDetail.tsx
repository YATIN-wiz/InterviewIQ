import { AppShell } from "@/components/AppShell";
import { EmptyState, ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill, formatDate } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Check, Pencil, Plus, RotateCw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useRoute } from "wouter";
import { toast } from "sonner";

const FACT_TYPES = ["summary", "experience", "education", "skill", "project", "achievement", "certification"] as const;

export default function ResumeDetail() {
  const [, params] = useRoute("/resumes/:id");
  const resumeId = params?.id ?? "";
  const utils = trpc.useUtils();
  const list = trpc.resumes.list.useQuery();
  const facts = trpc.resumes.facts.useQuery({ resumeId }, { enabled: !!resumeId });
  const resume = list.data?.find(r => r.id === resumeId);

  const refresh = () => {
    utils.resumes.facts.invalidate({ resumeId });
    utils.resumes.list.invalidate();
    utils.dashboard.summary.invalidate();
  };

  const updateFact = trpc.resumes.updateFact.useMutation({
    onSuccess: () => {
      refresh();
    },
    onError: e => toast.error(e.message),
  });
  const confirmAll = trpc.resumes.confirmAllFacts.useMutation({
    onSuccess: () => {
      refresh();
      toast.success("All unreviewed facts confirmed");
    },
    onError: e => toast.error(e.message),
  });
  const addFact = trpc.resumes.addFact.useMutation({
    onSuccess: () => {
      refresh();
      toast.success("Fact added and confirmed");
    },
    onError: e => toast.error(e.message),
  });
  const retry = trpc.resumes.retryExtraction.useMutation({
    onSuccess: result => {
      refresh();
      if (result.status === "succeeded") {
        toast.success("Resume facts extracted");
      } else {
        toast.error(result.error ?? "Extraction failed again.");
      }
    },
    onError: e => toast.error(e.message),
  });

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ subject: "", factText: "", factType: "experience" as (typeof FACT_TYPES)[number] });
  const [adding, setAdding] = useState(false);
  const [newFact, setNewFact] = useState({ subject: "", factText: "", factType: "skill" as (typeof FACT_TYPES)[number] });

  const grouped = useMemo(() => {
    const map = new Map<string, typeof facts.data>();
    for (const fact of facts.data ?? []) {
      const key = fact.factType;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(fact);
    }
    return [...map.entries()];
  }, [facts.data]);

  const pending = (facts.data ?? []).filter(f => f.reviewStatus === "unreviewed").length;
  const confirmed = (facts.data ?? []).filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected").length;

  if (list.isLoading || facts.isLoading) {
    return (
      <AppShell>
        <LoadingBlock label="Loading extracted facts" />
      </AppShell>
    );
  }
  if (!resume) {
    return (
      <AppShell>
        <ErrorNote>Resume not found.</ErrorNote>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        eyebrow="Resume review"
        title={resume.versionLabel}
        description="Confirm what is accurate, correct what is not, and reject anything that should not become interview context. Rejected and unreviewed facts are never used."
        actions={
          <>
            <Link href="/resumes">
              <Button variant="ghost" size="sm" className="rounded-full text-xs">
                All resumes
              </Button>
            </Link>
            <Button
              size="sm"
              className="rounded-full text-xs"
              disabled={pending === 0 || confirmAll.isPending}
              onClick={() => confirmAll.mutate({ resumeId })}
            >
              Confirm {pending} unreviewed
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ["Facts", String(facts.data?.length ?? 0)],
          ["Confirmed", String(confirmed)],
          ["Awaiting review", String(pending)],
          ["Source", `${resume.pageCount ?? "?"} pages`],
        ].map(([k, v]) => (
          <div key={k} className="panel px-4 py-3">
            <div className="label-mono">{k}</div>
            <div className="code mt-1 text-lg font-bold text-white">{v}</div>
          </div>
        ))}
      </div>

      {resume.extractionStatus === "failed" && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/35 bg-rose-500/12 p-4">
          <div>
            <div className="text-sm font-semibold text-white">Extraction failed</div>
            <p className="mt-1 text-xs text-rose-300">{resume.extractionError}</p>
          </div>
          <Button variant="secondary" size="sm" className="gap-1.5" disabled={retry.isPending} onClick={() => retry.mutate({ resumeId })}>
            <RotateCw className={`h-3 w-3 ${retry.isPending ? "animate-spin" : ""}`} /> {retry.isPending ? "Retrying…" : "Retry"}
          </Button>
        </div>
      )}

      {grouped.length === 0 ? (
        <EmptyState
          title="No facts extracted"
          description="This resume produced no structured facts. Add facts manually below, or upload a text-based PDF."
        />
      ) : (
        <div className="space-y-7">
          {grouped.map(([type, items]) => (
            <section key={type}>
              <div className="mb-2 flex items-center gap-2">
                <SectionLabel className="capitalize">{type}</SectionLabel>
                <span className="code text-xs text-zinc-500">{items!.length}</span>
              </div>
              <div className="panel divide-y divide-white/[0.06]">
                {items!.map(fact => {
                  const isEditing = editing === fact.id;
                  const isUsed = fact.reviewStatus === "confirmed" || fact.reviewStatus === "corrected";
                  return (
                    <div key={fact.id} className={`px-4 py-3.5 ${fact.reviewStatus === "rejected" ? "opacity-45" : ""}`}>
                      {isEditing ? (
                        <div className="space-y-2">
                          <div className="flex gap-2">
                            <Select value={draft.factType} onValueChange={value => setDraft({ ...draft, factType: value as typeof draft.factType })}>
                              <SelectTrigger className="h-8 w-[150px] text-[12px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {FACT_TYPES.map(t => (
                                  <SelectItem key={t} value={t}>
                                    {t}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Input
                              className="h-8 text-[12.5px]"
                              value={draft.subject}
                              onChange={e => setDraft({ ...draft, subject: e.target.value })}
                              placeholder="Subject"
                            />
                          </div>
                          <Textarea rows={3} className="text-[12.5px]" value={draft.factText} onChange={e => setDraft({ ...draft, factText: e.target.value })} />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              className="h-7 gap-1 text-[11px]"
                              disabled={!draft.subject.trim() || !draft.factText.trim()}
                              onClick={() => {
                                updateFact.mutate({
                                  factId: fact.id,
                                  subject: draft.subject.trim(),
                                  factText: draft.factText.trim(),
                                  factType: draft.factType,
                                  reviewStatus: "corrected",
                                });
                                setEditing(null);
                              }}
                            >
                              <Check className="h-3 w-3" /> Save correction
                            </Button>
                            <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => setEditing(null)}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-start gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white">{fact.subject}</span>
                              <StatusPill status={fact.reviewStatus} />
                              {fact.sourceType === "manual" && (
                                <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] font-medium text-zinc-400">manual</span>
                              )}
                              {fact.confidence && (
                                <span className="code text-[11px] text-zinc-500">
                                  confidence {(Number(fact.confidence) * 100).toFixed(0)}%
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-zinc-300">{fact.factText}</p>
                            {fact.sourceLocator?.excerpt && (
                              <p className="mt-1.5 border-l-2 border-[#ff5a1f]/35 pl-2.5 text-[11.5px] leading-relaxed text-zinc-400">
                                “{fact.sourceLocator.excerpt}”
                                {fact.sourceLocator.section ? ` — ${fact.sourceLocator.section}` : ""}
                                {fact.sourceLocator.page ? `, p.${fact.sourceLocator.page}` : ""}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {!isUsed && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-50"
                                onClick={() => updateFact.mutate({ factId: fact.id, reviewStatus: "confirmed" })}
                              >
                                <Check className="mr-1 h-3 w-3" /> Confirm
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-zinc-500 hover:text-white"
                              onClick={() => {
                                setEditing(fact.id);
                                setDraft({
                                  subject: fact.subject,
                                  factText: fact.factText,
                                  factType: fact.factType as typeof draft.factType,
                                });
                              }}
                              aria-label="Edit fact"
                            >
                              <Pencil className="h-3 w-3" />
                            </Button>
                            {fact.reviewStatus !== "rejected" && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-[color:var(--danger)]"
                                onClick={() => updateFact.mutate({ factId: fact.id, reviewStatus: "rejected" })}
                                aria-label="Reject fact"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <div className="panel mt-8 p-5">
        <div className="flex items-center justify-between">
          <SectionLabel>Add a fact manually</SectionLabel>
          <Button variant="ghost" size="sm" className="gap-1 text-[11px]" onClick={() => setAdding(!adding)}>
            <Plus className="h-3 w-3" /> {adding ? "Close" : "Add"}
          </Button>
        </div>
        {adding && (
          <div className="mt-3 space-y-2">
            <div className="flex gap-2">
              <Select value={newFact.factType} onValueChange={value => setNewFact({ ...newFact, factType: value as typeof newFact.factType })}>
                <SelectTrigger className="h-8 w-[150px] text-[12px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FACT_TYPES.map(t => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="h-8 text-[12.5px]"
                placeholder="Subject, e.g. Kubernetes"
                value={newFact.subject}
                onChange={e => setNewFact({ ...newFact, subject: e.target.value })}
              />
            </div>
            <Textarea
              rows={2}
              className="text-[12.5px]"
              placeholder="What should the interviewer know?"
              value={newFact.factText}
              onChange={e => setNewFact({ ...newFact, factText: e.target.value })}
            />
            <Button
              size="sm"
              disabled={!newFact.subject.trim() || !newFact.factText.trim() || addFact.isPending}
              onClick={() => {
                addFact.mutate({ resumeId, ...newFact, subject: newFact.subject.trim(), factText: newFact.factText.trim() });
                setNewFact({ subject: "", factText: "", factType: "skill" });
                setAdding(false);
              }}
            >
              Add and confirm
            </Button>
          </div>
        )}
        <p className="mt-3 text-[11.5px] text-muted-foreground">
          Uploaded {formatDate(resume.createdAt)} · parser {resume.parserVersion} · stored privately as{" "}
          <span className="code">{resume.fileObjectKey.slice(0, 46)}…</span>
        </p>
      </div>
    </AppShell>
  );
}
