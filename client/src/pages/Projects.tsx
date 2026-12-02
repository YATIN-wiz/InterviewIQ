import { AppShell } from "@/components/AppShell";
import { EmptyState, ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { FolderGit2, Loader2, Link2, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type ProjectDraft = {
  name: string;
  summary: string;
  technologies: string;
  candidateContribution: string;
};

const emptyDraft: ProjectDraft = { name: "", summary: "", technologies: "", candidateContribution: "" };

export default function Projects() {
  const utils = trpc.useUtils();
  const projects = trpc.projects.list.useQuery();
  const consents = trpc.consents.list.useQuery();
  const sourceConsent = consents.data?.some(c => c.consentType === "source_access" && c.status === "granted");

  const refresh = () => {
    utils.projects.list.invalidate();
    utils.dashboard.summary.invalidate();
  };

  const create = trpc.projects.create.useMutation({ onSuccess: () => { refresh(); toast.success("Project saved"); setEditing(null); }, onError: e => toast.error(e.message) });
  const update = trpc.projects.update.useMutation({ onSuccess: () => { refresh(); toast.success("Project updated"); setEditing(null); }, onError: e => toast.error(e.message) });
  const remove = trpc.projects.delete.useMutation({ onSuccess: () => { refresh(); toast.success("Project removed"); }, onError: e => toast.error(e.message) });
  const addSource = trpc.projects.addSource.useMutation({ onSuccess: () => { refresh(); toast.success("Source attached. Run analysis to ground the interview."); setSourceDialog(null); }, onError: e => toast.error(e.message) });
  const analyze = trpc.projects.analyzeSource.useMutation({
    onSuccess: result => {
      refresh();
      if (result.status === "failed") toast.error(result.error ?? "Analysis failed");
      else toast.success(`Analyzed ${result.facts} facts at revision ${String(result.revision).slice(0, 8)}`);
    },
    onError: e => toast.error(e.message),
  });
  const revoke = trpc.projects.revokeSource.useMutation({ onSuccess: () => { refresh(); toast.success("Access revoked; the source will no longer be used."); } });
  const deleteSource = trpc.projects.deleteSource.useMutation({ onSuccess: () => refresh() });
  const grant = trpc.consents.grant.useMutation({
    onSuccess: () => {
      utils.consents.list.invalidate();
      toast.success("Source-access consent granted");
    },
  });

  const [editing, setEditing] = useState<{ id?: string; draft: ProjectDraft } | null>(null);
  const [sourceDialog, setSourceDialog] = useState<{ projectId: string; type: "github_repo" | "portfolio_url" | "demo_url"; url: string; privateRepo: boolean } | null>(null);
  const [busySource, setBusySource] = useState<string | null>(null);

  const submitProject = () => {
    if (!editing) return;
    const payload = {
      name: editing.draft.name.trim(),
      summary: editing.draft.summary.trim(),
      technologies: editing.draft.technologies.split(",").map(t => t.trim()).filter(Boolean),
      candidateContribution: editing.draft.candidateContribution.trim() || null,
    };
    if (!payload.name || !payload.summary) return toast.error("Name and summary are required.");
    if (editing.id) update.mutate({ projectId: editing.id, ...payload });
    else create.mutate({ ...payload, status: "confirmed" });
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Candidate evidence"
        title="Projects & sources"
        description="Describe what you built and what you personally owned. Repository analysis adds cited technical evidence; it never claims authorship for you."
        actions={
          <Button className="rounded-full px-4" onClick={() => setEditing({ draft: emptyDraft })}>
            Add project
          </Button>
        }
      />

      {!sourceConsent && (
        <div className="panel mb-6 flex flex-wrap items-center justify-between gap-3 border-[color:var(--amber)]/25 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--amber)]" />
            <div>
              <div className="text-sm font-semibold text-white">Source-access consent required</div>
              <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">
                Analyzing an external repository or page means sending that content to the interview model. You choose which
                sources to attach, and you can revoke access at any time.
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => grant.mutate({ consentType: "source_access" })}>
            Grant consent
          </Button>
        </div>
      )}

      {projects.isLoading ? (
        <LoadingBlock label="Loading projects" />
      ) : projects.error ? (
        <ErrorNote>{projects.error.message}</ErrorNote>
      ) : projects.data!.length === 0 ? (
        <EmptyState
          title="No projects yet"
          description="Add the two or three projects you want to be interviewed about. Projects detected in your resume appear here for confirmation."
          icon={<FolderGit2 className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-4">
          {projects.data!.map(project => (
            <div key={project.id} className="panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-bold text-white">{project.name}</h3>
                    <StatusPill status={project.status} />
                  </div>
                  <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">{project.summary}</p>
                  {project.candidateContribution && (
                    <p className="mt-2 max-w-3xl border-l-2 border-[#ff5a1f]/35 pl-3 text-xs leading-relaxed text-zinc-200">
                      <span className="mr-2 font-semibold text-[#ff8a5c]">Your contribution:</span>
                      {project.candidateContribution}
                    </p>
                  )}
                  {project.technologies?.length ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {project.technologies.map(tech => (
                        <span key={tech} className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                          {tech}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {project.status !== "confirmed" && (
                    <Button size="sm" variant="ghost" className="h-7 text-[11px] text-[color:var(--ok)]" onClick={() => update.mutate({ projectId: project.id, status: "confirmed" })}>
                      Confirm
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px]"
                    onClick={() =>
                      setEditing({
                        id: project.id,
                        draft: {
                          name: project.name,
                          summary: project.summary,
                          technologies: (project.technologies ?? []).join(", "),
                          candidateContribution: project.candidateContribution ?? "",
                        },
                      })
                    }
                  >
                    Edit
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-[color:var(--danger)]" onClick={() => remove.mutate({ projectId: project.id })} aria-label="Delete project">
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>

              <div className="mt-4 border-t border-white/[0.07] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <SectionLabel>Sources</SectionLabel>
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-[10.5px]" onClick={() => setSourceDialog({ projectId: project.id, type: "github_repo", url: "", privateRepo: false })}>
                      <Link2 className="h-3 w-3" /> GitHub
                    </Button>
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-[10.5px]" onClick={() => setSourceDialog({ projectId: project.id, type: "portfolio_url", url: "", privateRepo: false })}>
                      Portfolio
                    </Button>
                  </div>
                </div>
                {project.sources.length === 0 ? (
                  <p className="text-[11.5px] text-muted-foreground">
                    No external sources. The interviewer will use your description and resume facts only.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {project.sources.map(source => (
                      <div key={source.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#ff7a45]">
                            {source.sourceType === "github_repo" ? "repo" : "page"}
                          </span>
                          <a href={source.canonicalUrl} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-100 hover:text-[#ff7a45] hover:underline">
                            {source.canonicalUrl}
                          </a>
                          <StatusPill status={source.status === "revoked" ? "revoked" : source.analysisStatus} />
                          {source.analysisStatus !== "succeeded" && source.status !== "revoked" && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-6 text-[10px]"
                              disabled={analyze.isPending}
                              onClick={() => {
                                setBusySource(source.id);
                                analyze.mutate({ sourceId: source.id }, { onSettled: () => setBusySource(null) });
                              }}
                            >
                              {analyze.isPending && busySource === source.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Analyze"}
                            </Button>
                          )}
                          {source.status !== "revoked" && (
                            <Button size="sm" variant="ghost" className="h-6 text-[10px]" onClick={() => revoke.mutate({ sourceId: source.id })}>
                              Revoke
                            </Button>
                          )}
                          <Button size="icon" variant="ghost" className="h-6 w-6 text-muted-foreground hover:text-[color:var(--danger)]" onClick={() => deleteSource.mutate({ sourceId: source.id })} aria-label="Remove source">
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                        {source.analysisError && <p className="mt-1.5 text-[11px] text-[color:var(--danger)]">{source.analysisError}</p>}
                        {source.analysisSummary && (
                          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                            {source.analysisSummary.slice(0, 320)}
                            {source.analyzedRevision && <span className="code ml-2 text-zinc-500">@{source.analyzedRevision.slice(0, 8)}</span>}
                          </p>
                        )}
                        {(source.analysisFacts?.length ?? 0) > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {source.analysisFacts!.slice(0, 6).map((fact, i) => (
                              <span key={i} className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-medium text-zinc-300">
                                {fact.subject}
                              </span>
                            ))}
                            {source.analysisFacts!.length > 6 && (
                              <span className="text-[10.5px] text-zinc-500">+{source.analysisFacts!.length - 6}</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Project dialog */}
      <Dialog open={!!editing} onOpenChange={value => !value && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit project" : "Add project"}</DialogTitle>
            <DialogDescription>Be specific about what you designed, built and owned. This becomes interview evidence.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <SectionLabel className="mb-1.5">Name</SectionLabel>
              <Input value={editing?.draft.name ?? ""} onChange={e => editing && setEditing({ ...editing, draft: { ...editing.draft, name: e.target.value } })} maxLength={200} />
            </div>
            <div>
              <SectionLabel className="mb-1.5">Summary</SectionLabel>
              <Textarea rows={3} value={editing?.draft.summary ?? ""} onChange={e => editing && setEditing({ ...editing, draft: { ...editing.draft, summary: e.target.value } })} placeholder="What it does, the interesting design choices and the outcome." />
            </div>
            <div>
              <SectionLabel className="mb-1.5">Technologies</SectionLabel>
              <Input value={editing?.draft.technologies ?? ""} onChange={e => editing && setEditing({ ...editing, draft: { ...editing.draft, technologies: e.target.value } })} placeholder="Python, PostgreSQL, Kafka" />
            </div>
            <div>
              <SectionLabel className="mb-1.5">Your contribution</SectionLabel>
              <Textarea rows={2} value={editing?.draft.candidateContribution ?? ""} onChange={e => editing && setEditing({ ...editing, draft: { ...editing.draft, candidateContribution: e.target.value } })} placeholder="I designed the schema and wrote the ingestion path…" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={submitProject} disabled={create.isPending || update.isPending}>Save project</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Source dialog */}
      <Dialog open={!!sourceDialog} onOpenChange={value => !value && setSourceDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Attach a source</DialogTitle>
            <DialogDescription>
              Public repositories are analyzed at a specific commit. Secrets and binaries are excluded, and repository text is treated as data, never instructions.
            </DialogDescription>
          </DialogHeader>
          {sourceDialog && (
            <div className="space-y-3">
              <div>
                <SectionLabel className="mb-1.5">Type</SectionLabel>
                <Select value={sourceDialog.type} onValueChange={value => setSourceDialog({ ...sourceDialog, type: value as typeof sourceDialog.type })}>
                  <SelectTrigger className="h-9 text-[12.5px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="github_repo">GitHub repository</SelectItem>
                    <SelectItem value="portfolio_url">Portfolio page</SelectItem>
                    <SelectItem value="demo_url">Demo page</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <SectionLabel className="mb-1.5">URL</SectionLabel>
                <Input
                  value={sourceDialog.url}
                  onChange={e => setSourceDialog({ ...sourceDialog, url: e.target.value })}
                  placeholder={sourceDialog.type === "github_repo" ? "https://github.com/owner/repo" : "https://your-portfolio.dev/project"}
                />
              </div>
              {sourceDialog.type === "github_repo" && (
                <label className="flex items-start gap-2 text-[12px] text-muted-foreground">
                  <Checkbox
                    className="mt-0.5"
                    checked={sourceDialog.privateRepo}
                    onCheckedChange={value => setSourceDialog({ ...sourceDialog, privateRepo: value === true })}
                  />
                  This repository is private and I authorize read-only analysis of it.
                </label>
              )}
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Analysis is bounded to allow-listed text files. A repository never proves individual authorship — your declared
                contribution is kept separately.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSourceDialog(null)}>Cancel</Button>
            <Button
              disabled={!sourceDialog?.url.trim() || addSource.isPending}
              onClick={() =>
                sourceDialog &&
                addSource.mutate({
                  projectId: sourceDialog.projectId,
                  url: sourceDialog.url.trim(),
                  sourceType: sourceDialog.type,
                  accessMode: sourceDialog.privateRepo ? "oauth_authorized" : "public",
                })
              }
            >
              Attach source
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
