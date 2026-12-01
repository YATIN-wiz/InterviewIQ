import { AppShell } from "@/components/AppShell";
import { EmptyState, ErrorNote, LoadingBlock, PageHeader, SectionLabel, StatusPill, formatDate } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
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
import { BriefcaseBusiness, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

export default function Jobs() {
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const jobs = trpc.jobs.list.useQuery();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    companyName: "",
    jobTitle: "",
    seniority: "mid",
    jobDescription: "",
  });

  const create = trpc.jobs.create.useMutation({
    onSuccess: result => {
      utils.jobs.list.invalidate();
      utils.dashboard.summary.invalidate();
      setOpen(false);
      if (result.status === "failed") {
        toast.error(result.error ?? "Could not analyze the job description.");
        navigate(`/jobs/${result.id}`);
        return;
      }
      toast.success("Competencies extracted");
      navigate(`/jobs/${result.id}`);
    },
    onError: error => toast.error(error.message),
  });

  const remove = trpc.jobs.delete.useMutation({
    onSuccess: () => {
      utils.jobs.list.invalidate();
      toast.success("Job profile removed");
    },
    onError: e => toast.error(e.message),
  });

  const submit = () => {
    if (!form.companyName.trim() || !form.jobTitle.trim()) return toast.error("Add the company and job title.");
    if (form.jobDescription.trim().length < 80) return toast.error("Paste the full job description (at least 80 characters).");
    create.mutate({
      companyName: form.companyName.trim(),
      jobTitle: form.jobTitle.trim(),
      seniority: form.seniority as "intern" | "entry" | "junior" | "mid" | "senior" | "unknown",
      jobDescription: form.jobDescription.trim(),
    });
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Role intelligence"
        title="Target roles"
        description="Paste the job description you are preparing for. InterviewIQ turns it into prioritized competencies with JD excerpts, then matches them against your confirmed evidence."
        actions={
          <Button className="font-mono text-[11px] uppercase tracking-[0.12em]" onClick={() => setOpen(true)}>
            Add target role
          </Button>
        }
      />

      {jobs.isLoading ? (
        <LoadingBlock label="Loading target roles" />
      ) : jobs.error ? (
        <ErrorNote>{jobs.error.message}</ErrorNote>
      ) : jobs.data!.length === 0 ? (
        <EmptyState
          title="No target roles yet"
          description="Add the role you are preparing for. The job description is the source of what the interviewer will assess — never invented company facts."
          icon={<BriefcaseBusiness className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {jobs.data!.map(job => (
            <div key={job.id} className="panel flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/jobs/${job.id}`} className="block truncate text-[14.5px] text-white hover:text-[color:var(--signal)]">
                    {job.jobTitle}
                  </Link>
                  <div className="mt-0.5 text-[12.5px] text-muted-foreground">{job.companyName}</div>
                </div>
                <StatusPill status={job.parseStatus} />
              </div>
              <p className="mt-3 line-clamp-3 text-[12px] leading-relaxed text-muted-foreground">{job.jobDescription}</p>
              <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                  {job.seniority} · {formatDate(job.createdAt)}
                </span>
                <div className="flex items-center gap-1">
                  <Link href={`/jobs/${job.id}`} className="font-mono text-[10px] uppercase tracking-[0.1em] text-[color:var(--signal)] hover:underline">
                    Open
                  </Link>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-muted-foreground hover:text-[color:var(--danger)]"
                    onClick={() => remove.mutate({ jobId: job.id })}
                    aria-label="Delete job profile"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={value => (create.isPending ? undefined : setOpen(value))}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add a target role</DialogTitle>
            <DialogDescription>
              Paste the job description exactly as posted. Competencies are extracted with a supporting excerpt, so you can see
              what each requirement is based on.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <SectionLabel className="mb-1.5">Company</SectionLabel>
                <Input value={form.companyName} onChange={e => setForm({ ...form, companyName: e.target.value })} placeholder="Northwind Payments" maxLength={200} />
              </div>
              <div>
                <SectionLabel className="mb-1.5">Job title</SectionLabel>
                <Input value={form.jobTitle} onChange={e => setForm({ ...form, jobTitle: e.target.value })} placeholder="Senior Backend Engineer" maxLength={200} />
              </div>
            </div>
            <div>
              <SectionLabel className="mb-1.5">Seniority</SectionLabel>
              <Select value={form.seniority} onValueChange={value => setForm({ ...form, seniority: value })}>
                <SelectTrigger className="h-9 text-[12.5px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["intern", "entry", "junior", "mid", "senior", "unknown"].map(level => (
                    <SelectItem key={level} value={level}>
                      {level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <SectionLabel className="mb-1.5">Job description</SectionLabel>
              <Textarea
                rows={10}
                className="font-mono text-[11.5px] leading-relaxed"
                value={form.jobDescription}
                onChange={e => setForm({ ...form, jobDescription: e.target.value })}
                placeholder="Paste responsibilities, requirements and nice-to-haves…"
              />
            </div>
            {create.isPending && (
              <div className="flex items-center gap-2 rounded-md border border-[color:var(--signal)]/20 bg-[color:var(--signal)]/[0.05] px-3 py-2 text-[12px] text-[color:var(--signal)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Extracting competencies and matching your evidence — this takes 15–30 seconds…
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={create.isPending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={create.isPending}>
              {create.isPending ? "Analyzing…" : "Extract competencies"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
