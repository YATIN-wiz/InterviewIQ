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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "wouter";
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

export default function Resumes() {
  const utils = trpc.useUtils();
  const list = trpc.resumes.list.useQuery();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [stage, setStage] = useState<"idle" | "uploading" | "extracting">("idle");
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = trpc.resumes.upload.useMutation({
    onSuccess: result => {
      setStage("idle");
      utils.resumes.list.invalidate();
      utils.dashboard.summary.invalidate();
      if (result.extractionStatus === "failed") {
        toast.error(result.error ?? "Text could not be extracted from that resume.");
      } else {
        toast.success("Resume parsed. Review the extracted facts next.");
      }
      setOpen(false);
      setFile(null);
      setLabel("");
    },
    onError: error => {
      setStage("idle");
      toast.error(error.message);
    },
  });

  const setActive = trpc.resumes.setActive.useMutation({
    onSuccess: () => {
      utils.resumes.list.invalidate();
      utils.dashboard.summary.invalidate();
      toast.success("Active resume updated");
    },
    onError: e => toast.error(e.message),
  });

  const remove = trpc.resumes.delete.useMutation({
    onSuccess: () => {
      utils.resumes.list.invalidate();
      utils.dashboard.summary.invalidate();
      toast.success("Resume removed");
    },
    onError: e => toast.error(e.message),
  });

  const submitUpload = async () => {
    if (!file) return toast.error("Choose a PDF or DOCX file.");
    if (!label.trim()) return toast.error("Give this version a label, e.g. Backend CV 2026.");
    if (file.size > 10 * 1024 * 1024) return toast.error("Resumes must be 10 MB or smaller.");
    setStage("uploading");
    const dataBase64 = await toBase64(file);
    setStage("extracting");
    upload.mutate({
      filename: file.name,
      mimeType: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      versionLabel: label.trim(),
      dataBase64,
    });
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Candidate context"
        title="Resume library"
        description="Each version is parsed into structured facts with page and excerpt provenance. Only facts you confirm are used as interview context."
        actions={
          <Dialog open={open} onOpenChange={value => (stage === "idle" ? setOpen(value) : undefined)}>
            <DialogTrigger asChild>
              <Button className="gap-2 rounded-full px-4">
                <Upload className="h-4 w-4" /> Upload resume
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Upload a resume</DialogTitle>
                <DialogDescription>
                  PDF or DOCX, up to 10 MB. The file is stored privately; extraction usually takes 15–40 seconds.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <SectionLabel className="mb-1.5">File</SectionLabel>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="block w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#ff5a1f]/15 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[#ff8a5c]"
                    onChange={e => {
                      const chosen = e.target.files?.[0] ?? null;
                      setFile(chosen);
                      if (chosen && !label) setLabel(chosen.name.replace(/\.(pdf|docx)$/i, "").slice(0, 60));
                    }}
                  />
                </div>
                <div>
                  <SectionLabel className="mb-1.5">Version label</SectionLabel>
                  <Input value={label} onChange={e => setLabel(e.target.value)} placeholder="Backend CV · Nov 2026" maxLength={80} />
                </div>
                {stage !== "idle" && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#ff5a1f]/35 bg-[#ff5a1f]/12 px-3 py-2 text-xs text-[#ff8a5c]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {stage === "uploading" ? "Uploading…" : "Extracting facts, this can take up to a minute…"}
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setOpen(false)} disabled={stage !== "idle"}>
                  Cancel
                </Button>
                <Button onClick={submitUpload} disabled={stage !== "idle" || !file}>
                  {stage === "idle" ? "Parse resume" : "Working…"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="panel-quiet mb-6 px-4 py-3 text-xs leading-relaxed text-zinc-300">
        <span className="font-semibold text-[#ff8a5c]">How this works:</span> Upload your PDF or DOCX resume, open it to confirm
        the extracted facts, and then head to <Link href="/job-board" className="font-semibold text-[#ff7a45] hover:underline">Job board</Link> or{" "}
        <Link href="/readiness" className="font-semibold text-[#ff7a45] hover:underline">Screening</Link>.
      </div>

      {list.isLoading ? (
        <LoadingBlock label="Loading resumes" />
      ) : list.error ? (
        <ErrorNote>{list.error.message}</ErrorNote>
      ) : list.data!.length === 0 ? (
        <EmptyState
          title="No resume versions yet"
          description="Upload your current resume. InterviewIQ extracts education, experience, skills, projects and certifications, each with its source location, so you can correct anything before it is used."
          icon={<FileText className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-3">
          {list.data!.map(resume => (
            <div key={resume.id} className="panel flex flex-wrap items-center gap-4 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#ff5a1f]/15">
                <FileText className="h-4 w-4 text-[#ff7a45]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/resumes/${resume.id}`} className="truncate text-sm font-bold text-white hover:text-[#ff7a45]">
                    {resume.versionLabel}
                  </Link>
                  {resume.isActive && <StatusPill status="active" />}
                  <StatusPill status={resume.extractionStatus} />
                </div>
                <div className="mt-1 text-xs text-zinc-400">
                  {resume.originalFilename} · {(resume.fileSize / 1024).toFixed(0)} KB · uploaded {formatDate(resume.createdAt)}
                  {resume.pageCount ? ` · ${resume.pageCount} page${resume.pageCount === 1 ? "" : "s"}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!resume.isActive && (
                  <Button variant="ghost" size="sm" className="rounded-full text-xs" onClick={() => setActive.mutate({ resumeId: resume.id })}>
                    Set active
                  </Button>
                )}
                <Link href={`/resumes/${resume.id}`}>
                  <Button variant="outline" size="sm" className="rounded-full text-xs">
                    Review facts
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                  onClick={() => {
                    if (confirm("Delete this resume and its extracted facts? Completed interviews keep their own snapshot.")) {
                      remove.mutate({ resumeId: resume.id });
                    }
                  }}
                  aria-label="Delete resume"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
