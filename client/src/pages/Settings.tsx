import { AppShell } from "@/components/AppShell";
import { PageHeader, SectionLabel, StatusPill, formatDate } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { AlertTriangle, Database, FileText, Github, Lock, Mic, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type ConsentType = "audio_processing" | "source_access" | "model_improvement_opt_in";

type ConsentRecord = {
  id: string;
  consentType: string;
  status: string;
  policyVersion: string;
  grantedAt: Date | string;
  revokedAt: Date | string | null;
};

const CONSENTS: Array<{ type: ConsentType; title: string; icon: typeof Mic; body: string; defaultOn: boolean }> = [
  {
    type: "audio_processing",
    title: "Voice answer transcription",
    icon: Mic,
    body: "Spoken answers are transcribed by the speech provider so the interviewer can assess them. Raw audio is not stored by default; the transcript, timestamps and confidence scores are kept so you can review your report.",
    defaultOn: true,
  },
  {
    type: "source_access",
    title: "Project source analysis",
    icon: Github,
    body: "Read-only access to the GitHub repositories or portfolio pages you explicitly select, limited to the README, file tree and bounded high-value files. Secrets, binaries and environment files are never fetched.",
    defaultOn: true,
  },
  {
    type: "model_improvement_opt_in",
    title: "Model improvement research",
    icon: Lock,
    body: "Off by default. If enabled, anonymised interview traces may be used to evaluate and improve InterviewIQ's rubric and interviewer behaviour. Separate from product analytics; revoke at any time.",
    defaultOn: false,
  },
];

export default function Settings() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const consents = trpc.consents.list.useQuery();
  const [confirmation, setConfirmation] = useState("");
  const [showDelete, setShowDelete] = useState(false);

  const latestByType = new Map<string, ConsentRecord>();
  for (const record of consents.data ?? []) {
    if (!latestByType.has(record.consentType)) latestByType.set(record.consentType, record);
  }

  const grant = trpc.consents.grant.useMutation({
    onSuccess: async () => {
      toast.success("Consent recorded");
      await utils.consents.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const revoke = trpc.consents.revoke.useMutation({
    onSuccess: async () => {
      toast.success("Consent revoked");
      await utils.consents.list.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const deleteAll = trpc.data.deleteAll.useMutation({
    onSuccess: async () => {
      toast.success("All candidate data deleted");
      setShowDelete(false);
      setConfirmation("");
      await utils.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const active = (type: ConsentType) => latestByType.get(type)?.status === "granted";

  return (
    <AppShell>
      <PageHeader
        eyebrow="Settings"
        title="Privacy, consent and data"
        description="You decide what InterviewIQ may process. Consent is recorded with a policy version and timestamp, and every change is auditable."
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="panel p-6">
            <div className="mb-4 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[color:var(--signal)]" />
              <SectionLabel>Consent</SectionLabel>
            </div>
            <div className="space-y-4">
              {CONSENTS.map(consent => {
                const record = latestByType.get(consent.type);
                const isActive = active(consent.type);
                const Icon = consent.icon;
                return (
                  <div key={consent.type} className="rounded-[5px] border border-white/[0.07] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-white/50" />
                        <div className="min-w-0">
                          <div className="text-[13.5px] text-white">{consent.title}</div>
                          <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                            {record ? `policy ${record.policyVersion} · ${formatDate(record.grantedAt)}` : `default ${consent.defaultOn ? "on" : "off"}`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill status={isActive ? "active" : "revoked"} />
                        <Button
                          size="sm"
                          variant={isActive ? "secondary" : "default"}
                          disabled={grant.isPending || revoke.isPending}
                          onClick={() =>
                            isActive ? revoke.mutate({ consentType: consent.type }) : grant.mutate({ consentType: consent.type })
                          }
                        >
                          {isActive ? "Revoke" : "Grant"}
                        </Button>
                      </div>
                    </div>
                    <p className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground">{consent.body}</p>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
              Starting a new interview records audio-processing consent for that session again, so revoking it stops future voice sessions
              without deleting past transcripts.
            </p>
          </section>

          <section className="panel p-6">
            <div className="mb-3 flex items-center gap-2">
              <FileText className="h-4 w-4 text-white/50" />
              <SectionLabel>What is retained</SectionLabel>
            </div>
            <ul className="space-y-2 text-[12.5px] leading-relaxed text-muted-foreground">
              <li>• <span className="text-white/80">Resumes</span> — the file, extracted text, page-level source locations and every extracted fact with its review status.</li>
              <li>• <span className="text-white/80">Job descriptions</span> — the text plus competencies with the excerpt that justifies each one.</li>
              <li>• <span className="text-white/80">Project sources</span> — commit SHA, analysed file paths and bounded excerpts, cached by revision.</li>
              <li>• <span className="text-white/80">Interviews</span> — the frozen context snapshot, transcript, per-answer evaluations, next-action decisions and the report.</li>
              <li>• <span className="text-white/80">Audio</span> — not retained by default; only transcripts and delivery metrics persist.</li>
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
              Every session uses an immutable snapshot, so later edits never rewrite an old report.
            </p>
          </section>
        </div>

        <div className="space-y-4">
          <div className="panel p-5">
            <SectionLabel className="mb-3">Account</SectionLabel>
            <dl className="space-y-2 text-[12.5px]">
              <div className="flex justify-between gap-3 border-b border-white/[0.05] pb-2">
                <dt className="text-muted-foreground">Name</dt>
                <dd className="text-white">{user?.name ?? "Guest Candidate"}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-white/[0.05] pb-2">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="truncate text-white">{user?.email ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Access</dt>
                <dd className="text-white">Guest session (no sign-in)</dd>
              </div>
            </dl>
          </div>

          <div className="panel border-[color:var(--danger)]/20 p-5">
            <div className="mb-2 flex items-center gap-2">
              <Database className="h-4 w-4 text-[color:var(--danger)]" />
              <SectionLabel className="!text-[color:var(--danger)]">Delete all data</SectionLabel>
            </div>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Permanently removes your profile, resumes, facts, projects, sources, job profiles, interviews, transcripts, evaluations and
              reports. Consent records are revoked. This cannot be undone.
            </p>
            {!showDelete ? (
              <Button variant="secondary" size="sm" className="mt-4 gap-1.5 text-[color:var(--danger)]" onClick={() => setShowDelete(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Start deletion
              </Button>
            ) : (
              <div className="mt-4 space-y-2">
                <div className="flex items-start gap-2 text-[11.5px] text-[color:var(--amber)]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Type DELETE to confirm.
                </div>
                <input
                  value={confirmation}
                  onChange={event => setConfirmation(event.target.value)}
                  placeholder="DELETE"
                  className="w-full rounded-[5px] border border-white/10 bg-black/30 px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[color:var(--danger)]/50"
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    className={cn("gap-1.5", confirmation !== "DELETE" && "opacity-50")}
                    disabled={confirmation !== "DELETE" || deleteAll.isPending}
                    onClick={() => deleteAll.mutate()}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> {deleteAll.isPending ? "Deleting…" : "Delete everything"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setShowDelete(false); setConfirmation(""); }}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="panel p-5">
            <SectionLabel className="mb-2">Limitations</SectionLabel>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              InterviewIQ assesses interview answers only. It does not predict hiring outcomes, and delivery metrics such as pace or filler
              words never change content ratings. Accent, emotion and speaking style are not scored.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
