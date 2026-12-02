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
import { CompanyLogo } from "@/pages/JobBoard";
import { trpc } from "@/lib/trpc";
import { ArrowRight, BriefcaseBusiness, Globe, Loader2, Mic, Plus, ScanSearch, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

export default function Jobs() {
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const jobs = trpc.jobs.list.useQuery();
  const [filter, setFilter] = useState("");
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
      setForm({ companyName: "", jobTitle: "", seniority: "mid", jobDescription: "" });
      if (result.status === "failed") {
        toast.error(result.error ?? "Could not analyze the job description.");
        navigate(`/jobs/${result.id}`);
        return;
      }
      toast.success("Competencies extracted");
      navigate(`/jobs/${result.id}`);
    },
    onError: error => {
      toast.error(error.message);
    },
  });

  const remove = trpc.jobs.delete.useMutation({
    onSuccess: () => {
      utils.jobs.list.invalidate();
      toast.success("Saved role removed");
    },
    onError: e => toast.error(e.message),
  });

  const filteredJobs = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = jobs.data ?? [];
    if (!q) return list;
    return list.filter(
      j => j.jobTitle.toLowerCase().includes(q) || j.companyName.toLowerCase().includes(q)
    );
  }, [jobs.data, filter]);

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
        eyebrow="Saved roles"
        title="Target roles"
        description="Roles you’ve imported or added manually for competency analysis, screening, and mock interviews."
        actions={
          <>
            <Link href="/job-board">
              <Button variant="outline" className="gap-1.5 rounded-full px-4">
                <Globe className="h-4 w-4 text-[#ff7a45]" /> Browse job board
              </Button>
            </Link>
            <Button className="gap-1.5 rounded-full px-4" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Add job description
            </Button>
          </>
        }
      />

      {jobs.isLoading ? (
        <LoadingBlock label="Loading saved roles" />
      ) : jobs.error ? (
        <ErrorNote>{jobs.error.message}</ErrorNote>
      ) : jobs.data!.length === 0 ? (
        <EmptyState
          title="No saved target roles yet"
          description="Save a role from the live Job Board or paste any job description to extract key interview competencies."
          icon={<BriefcaseBusiness className="h-6 w-6" />}
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link href="/job-board">
                <Button variant="outline" className="gap-1.5 rounded-full px-4">
                  <Globe className="h-4 w-4 text-[#ff7a45]" /> Explore Job Board
                </Button>
              </Link>
              <Button className="gap-1.5 rounded-full px-4" onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" /> Paste job description
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-4">
          {jobs.data!.length > 3 && (
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <Input
                value={filter}
                onChange={e => setFilter(e.target.value)}
                placeholder="Filter saved roles…"
                className="h-9 rounded-full border-white/12 bg-white/[0.04] pl-10 text-xs"
              />
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {filteredJobs.map(job => (
              <div key={job.id} className="panel glass-interactive flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <CompanyLogo name={job.companyName} />
                      <div className="min-w-0">
                        <Link
                          href={`/jobs/${job.id}`}
                          className="block truncate text-[15px] font-bold text-white transition-colors hover:text-[#ff8a5c]"
                        >
                          {job.jobTitle}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400">
                          <span className="font-semibold text-zinc-200">{job.companyName}</span>
                          <span>·</span>
                          <span className="capitalize">{job.seniority}</span>
                        </div>
                      </div>
                    </div>
                    <StatusPill status={job.parseStatus} />
                  </div>

                  <p className="mt-3.5 line-clamp-2 text-xs leading-relaxed text-zinc-400">{job.jobDescription}</p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3.5">
                  <span className="text-[11px] text-zinc-500">Added {formatDate(job.createdAt)}</span>
                  <div className="flex items-center gap-1.5">
                    <Link href={`/readiness?job=${job.id}`}>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 rounded-full px-2.5 text-xs">
                        <ScanSearch className="h-3 w-3 text-[#ff7a45]" /> Screen
                      </Button>
                    </Link>
                    <Link href={`/interview/new?job=${job.id}`}>
                      <Button size="sm" variant="ghost" className="h-7 gap-1 rounded-full px-2.5 text-xs">
                        <Mic className="h-3 w-3 text-emerald-400" /> Practice
                      </Button>
                    </Link>
                    <Link href={`/jobs/${job.id}`}>
                      <Button size="sm" variant="secondary" className="h-7 gap-1 rounded-full px-3 text-xs">
                        Open <ArrowRight className="h-3 w-3" />
                      </Button>
                    </Link>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 rounded-full text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                      onClick={() => remove.mutate({ jobId: job.id })}
                      aria-label="Delete job profile"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog open={open} onOpenChange={value => (create.isPending ? undefined : setOpen(value))}>
        <DialogContent className="panel border-white/15 sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add a target role</DialogTitle>
            <DialogDescription>
              Paste the job description to extract competencies and match them against your resume.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <SectionLabel className="mb-1.5">Company</SectionLabel>
                <Input
                  value={form.companyName}
                  onChange={e => setForm({ ...form, companyName: e.target.value })}
                  placeholder="Northwind Payments"
                  maxLength={200}
                />
              </div>
              <div>
                <SectionLabel className="mb-1.5">Job title</SectionLabel>
                <Input
                  value={form.jobTitle}
                  onChange={e => setForm({ ...form, jobTitle: e.target.value })}
                  placeholder="Senior Backend Engineer"
                  maxLength={200}
                />
              </div>
            </div>
            <div>
              <SectionLabel className="mb-1.5">Seniority</SectionLabel>
              <Select value={form.seniority} onValueChange={value => setForm({ ...form, seniority: value })}>
                <SelectTrigger className="h-9 text-sm">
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
                rows={9}
                className="text-xs leading-relaxed"
                value={form.jobDescription}
                onChange={e => setForm({ ...form, jobDescription: e.target.value })}
                placeholder="Paste responsibilities, requirements and nice-to-haves…"
              />
            </div>
            {create.isPending && (
              <div className="flex items-center gap-2 rounded-xl border border-[#ff5a1f]/30 bg-[#ff5a1f]/12 px-3 py-2 text-xs text-[#ff8a5c]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Extracting competencies and matching your evidence…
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
