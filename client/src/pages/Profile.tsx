import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, SectionLabel } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const STYLES = ["balanced", "technical", "conversational"];
const DIFFICULTIES = ["supportive", "realistic", "demanding"];

export default function Profile() {
  const utils = trpc.useUtils();
  const profile = trpc.profile.get.useQuery();
  const save = trpc.profile.save.useMutation({
    onSuccess: () => {
      toast.success("Profile saved");
      utils.profile.get.invalidate();
      utils.dashboard.summary.invalidate();
    },
    onError: error => toast.error(error.message),
  });

  const [form, setForm] = useState({
    displayName: "",
    headline: "",
    locationText: "",
    careerBackground: "",
    skills: "",
    goals: "",
    style: "balanced",
    difficulty: "realistic",
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (profile.data && !loaded) {
      setForm({
        displayName: profile.data.displayName ?? "",
        headline: profile.data.headline ?? "",
        locationText: profile.data.locationText ?? "",
        careerBackground: profile.data.careerBackground ?? "",
        skills: (profile.data.skills ?? []).join(", "),
        goals: profile.data.goals ?? "",
        style: String((profile.data.interviewPreferences as { style?: string } | null)?.style ?? "balanced"),
        difficulty: String((profile.data.interviewPreferences as { difficulty?: string } | null)?.difficulty ?? "realistic"),
      });
      setLoaded(true);
    }
  }, [profile.data, loaded]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.displayName.trim()) {
      toast.error("Add your name so the interviewer can greet you properly.");
      return;
    }
    save.mutate({
      displayName: form.displayName.trim(),
      headline: form.headline.trim() || null,
      locationText: form.locationText.trim() || null,
      careerBackground: form.careerBackground.trim() || null,
      skills: form.skills
        .split(",")
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 40),
      goals: form.goals.trim() || null,
      interviewPreferences: { style: form.style, difficulty: form.difficulty, language: "en" },
    });
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Candidate context"
        title="Profile"
        description="The interviewer uses this context alongside your resume. Keep it short and specific; your resume carries the detail."
      />

      {profile.isLoading ? (
        <LoadingBlock label="Loading profile" />
      ) : (
        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="panel space-y-5 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" required>
                <Input
                  value={form.displayName}
                  onChange={e => setForm({ ...form, displayName: e.target.value })}
                  placeholder="Priya Raman"
                  maxLength={160}
                />
              </Field>
              <Field label="Headline">
                <Input
                  value={form.headline}
                  onChange={e => setForm({ ...form, headline: e.target.value })}
                  placeholder="Backend engineer · payments infrastructure"
                  maxLength={240}
                />
              </Field>
            </div>

            <Field label="Location" hint="Optional; never required for an interview.">
              <Input
                value={form.locationText}
                onChange={e => setForm({ ...form, locationText: e.target.value })}
                placeholder="Bengaluru, India"
                maxLength={160}
              />
            </Field>

            <Field label="Career background" hint="Two or three sentences about where you are in your career and what you have owned.">
              <Textarea
                rows={4}
                value={form.careerBackground}
                onChange={e => setForm({ ...form, careerBackground: e.target.value })}
                placeholder="Four years building event-driven services, currently owning a billing service…"
              />
            </Field>

            <Field label="Skills" hint="Comma separated. The job match also uses your confirmed resume facts.">
              <Input
                value={form.skills}
                onChange={e => setForm({ ...form, skills: e.target.value })}
                placeholder="Python, PostgreSQL, Kafka, Kubernetes"
              />
            </Field>

            <Field label="Goals" hint="What you want from practice right now.">
              <Textarea
                rows={3}
                value={form.goals}
                onChange={e => setForm({ ...form, goals: e.target.value })}
                placeholder="Prepare for senior backend loops at payments companies; get sharper on system design trade-offs."
              />
            </Field>
          </div>

          <div className="space-y-6">
            <div className="panel p-5">
              <SectionLabel className="mb-4">Interview preferences</SectionLabel>
              <div className="space-y-5">
                <div>
                  <div className="mb-2 text-[12.5px] text-white">Style</div>
                  <div className="flex flex-wrap gap-2">
                    {STYLES.map(style => (
                      <Choice key={style} active={form.style === style} onClick={() => setForm({ ...form, style })}>
                        {style}
                      </Choice>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-[12.5px] text-white">Pressure</div>
                  <div className="flex flex-wrap gap-2">
                    {DIFFICULTIES.map(difficulty => (
                      <Choice
                        key={difficulty}
                        active={form.difficulty === difficulty}
                        onClick={() => setForm({ ...form, difficulty })}
                      >
                        {difficulty}
                      </Choice>
                    ))}
                  </div>
                </div>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  These guide the interviewer's tone and the depth it pushes for. They do not change the rubric.
                </p>
              </div>
            </div>

            {save.error && <ErrorNote>{save.error.message}</ErrorNote>}

            <Button type="submit" className="w-full font-mono text-[11px] uppercase tracking-[0.14em]" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      )}
    </AppShell>
  );
}

function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] text-white">
        {label}
        {required && <span className="ml-1 text-[color:var(--signal)]">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-[11px] leading-relaxed text-muted-foreground">{hint}</span>}
    </label>
  );
}

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[4px] border px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.1em] transition-colors ${
        active
          ? "border-[color:var(--signal)]/50 bg-[color:var(--signal)]/10 text-white"
          : "border-white/10 text-muted-foreground hover:border-white/25 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
