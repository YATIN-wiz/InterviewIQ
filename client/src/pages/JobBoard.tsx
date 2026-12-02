import { AppShell } from "@/components/AppShell";
import { ErrorNote, LoadingBlock, PageHeader, ReadinessRing, SectionLabel } from "@/components/SignalBits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronRight,
  Dumbbell,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { toast } from "sonner";

type ExternalJob = RouterOutputs["jobs"]["searchExternal"]["jobs"][number];
type DeepFitResult = RouterOutputs["jobs"]["checkListingFit"];

const QUICK_TOPICS = ["Backend", "Frontend", "Full Stack", "Python", "React", "TypeScript", "DevOps", "Data"];

const LOGO_TONES = [
  "bg-[#ff5a1f]/15 text-[#ff8a5c] border-[#ff5a1f]/30",
  "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  "bg-amber-500/15 text-amber-300 border-amber-400/30",
  "bg-rose-500/15 text-rose-300 border-rose-400/30",
];

const FIT_BADGE = {
  strong: { label: "Strong match", dot: "bg-emerald-400", cls: "border-emerald-400/35 bg-emerald-500/12 text-emerald-300" },
  good: { label: "Good match", dot: "bg-amber-400", cls: "border-amber-400/35 bg-amber-500/12 text-amber-300" },
  partial: { label: "Partial match", dot: "bg-[#ff7a45]", cls: "border-[#ff5a1f]/35 bg-[#ff5a1f]/12 text-[#ff8a5c]" },
  low: { label: "Stretch role", dot: "bg-zinc-400", cls: "border-white/15 bg-white/[0.06] text-zinc-300" },
};

export function CompanyLogo({
  name,
  logoUrl,
  size = "md",
}: {
  name: string;
  logoUrl?: string | null;
  size?: "md" | "lg";
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [logoUrl]);

  const hash = name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const tone = LOGO_TONES[hash % LOGO_TONES.length];
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0]?.toUpperCase() ?? "")
      .join("") || "?";

  const dims = size === "lg" ? "h-12 w-12 rounded-2xl text-sm" : "h-10 w-10 rounded-xl text-xs";

  if (logoUrl && !broken) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden border border-white/15 bg-white p-1.5 shadow-sm",
          dims
        )}
      >
        <img
          src={logoUrl}
          alt={`${name} logo`}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div className={cn("flex shrink-0 items-center justify-center border font-bold", tone, dims)}>
      {initials}
    </div>
  );
}

function KeywordMatchGrid({ matched, missing }: { matched: string[]; missing: string[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Matched skills ({matched.length})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {matched.length > 0 ? (
            matched.map(k => (
              <span key={k} className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-200">
                {k}
              </span>
            ))
          ) : (
            <span className="text-xs text-zinc-400">None detected yet</span>
          )}
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-300">
          <XCircle className="h-3.5 w-3.5" />
          Missing or implicit ({missing.length})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {missing.length > 0 ? (
            missing.map(k => (
              <span key={k} className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-200">
                {k}
              </span>
            ))
          ) : (
            <span className="text-xs text-zinc-400">No major gaps detected</span>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-400">{label}</span>
        <span className="code font-bold text-white">{value}%</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className={cn("h-full rounded-full transition-all duration-500", color)}
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}

function RoleConsoleBody({
  listing,
  aiFit,
  isCheckingAi,
  aiError,
  hasSavedQualifications,
  activeResumeLabel,
  adHocResume,
  onAdHocChange,
  onRunAiCheck,
  onSaveRole,
  isSavingRole,
}: {
  listing: ExternalJob;
  aiFit?: DeepFitResult;
  isCheckingAi: boolean;
  aiError?: string;
  hasSavedQualifications: boolean;
  activeResumeLabel: string | null;
  adHocResume: string;
  onAdHocChange: (val: string) => void;
  onRunAiCheck: () => void;
  onSaveRole: () => void;
  isSavingRole: boolean;
}) {
  const quickFit = listing.fit;
  const topGap = aiFit?.missingKeywords[0] || quickFit?.missingKeywords[0] || listing.title;

  return (
    <div className="space-y-5">
      {/* Header card */}
      <div className="border-b border-white/[0.08] pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <CompanyLogo name={listing.companyName} logoUrl={listing.companyLogo} size="lg" />
            <div className="min-w-0">
              <h2 className="text-xl font-bold leading-snug text-white">{listing.title}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
                <span className="font-semibold text-zinc-200">{listing.companyName}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {listing.location}
                </span>
                <span>·</span>
                <span className="capitalize">{listing.seniority}</span>
                {listing.remote && (
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    Remote
                  </span>
                )}
                {listing.salary && (
                  <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                    {listing.salary}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 rounded-full px-3.5 text-xs"
              disabled={isSavingRole}
              onClick={onSaveRole}
            >
              {isSavingRole ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5 text-[#ff7a45]" />
              )}
              Save &amp; screen
            </Button>
            {listing.url && (
              <a href={listing.url} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="ghost" className="gap-1.5 rounded-full px-3 text-xs">
                  Posting <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* AI Fit Loading state */}
      {isCheckingAi && (
        <div className="flex items-center gap-3.5 rounded-xl border border-[#ff5a1f]/35 bg-[#ff5a1f]/10 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ff5a1f] text-white">
            <Loader2 className="h-4 w-4 animate-spin" />
          </span>
          <div className="text-xs leading-relaxed">
            <div className="font-bold text-white">Evaluating fit from your saved resume…</div>
            <div className="text-zinc-300">
              Comparing {activeResumeLabel || "your profile"} against {listing.companyName}’s requirements.
            </div>
          </div>
        </div>
      )}

      {aiError && <ErrorNote>{aiError}</ErrorNote>}

      {/* Full AI Fit Result */}
      {aiFit && (
        <div className="panel-quiet space-y-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ReadinessRing score={aiFit.overallScore} label="AI Fit" size={78} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#ff5a1f] px-2.5 py-0.5 text-xs font-bold text-white">
                    Grade {aiFit.grade}
                  </span>
                  <span className="text-sm font-bold text-white">
                    {aiFit.breakdown.keywordScore}% skill alignment
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-400">
                  Evaluated using <span className="font-semibold text-zinc-200">{aiFit.usedResumeLabel}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/training?mode=gap_defense&topic=${encodeURIComponent(topGap)}`}>
                <Button size="sm" variant="secondary" className="gap-1.5 rounded-full px-3.5 text-xs">
                  <Dumbbell className="h-3.5 w-3.5 text-emerald-400" /> Practice top gap
                </Button>
              </Link>
              <Button size="sm" className="gap-1.5 rounded-full px-4 text-xs" onClick={onSaveRole} disabled={isSavingRole}>
                {isSavingRole ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
                Import role
              </Button>
            </div>
          </div>

          {aiFit.aiSummary && (
            <div className="rounded-xl border border-[#ff5a1f]/30 bg-[#ff5a1f]/[0.08] p-3.5 text-xs leading-relaxed text-zinc-200">
              <span className="font-bold text-[#ff8a5c]">AI Assessment: </span>
              {aiFit.aiSummary}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <MetricBar label="Keywords" value={aiFit.breakdown.keywordScore} color="bg-[#ff5a1f]" />
            <MetricBar label="Impact" value={aiFit.breakdown.impactScore} color="bg-emerald-400" />
            <MetricBar label="Structure" value={aiFit.breakdown.structureScore} color="bg-amber-400" />
            <MetricBar label="Clarity" value={aiFit.breakdown.clarityScore} color="bg-rose-400" />
          </div>

          <KeywordMatchGrid matched={aiFit.matchedKeywords} missing={aiFit.missingKeywords} />

          {aiFit.topFixes.length > 0 && (
            <div className="space-y-2 pt-1">
              <SectionLabel>Recommended application improvements</SectionLabel>
              <div className="grid gap-2">
                {aiFit.topFixes.slice(0, 3).map((fix, idx) => (
                  <div key={idx} className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                          fix.priority === "high"
                            ? "bg-rose-500/20 text-rose-300"
                            : fix.priority === "medium"
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-emerald-500/20 text-emerald-300"
                        )}
                      >
                        {fix.priority}
                      </span>
                      <span>{fix.title}</span>
                    </div>
                    <p className="mt-1 leading-relaxed text-zinc-400">{fix.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick preview before AI runs */}
      {!aiFit && quickFit && (
        <div className="panel-quiet space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ReadinessRing score={quickFit.score} label="Quick Fit" size={74} />
              <div>
                <div className="text-sm font-bold text-white">
                  {FIT_BADGE[quickFit.verdict].label} · {quickFit.score}%
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Instant keyword match against{" "}
                  <span className="font-semibold text-zinc-200">{activeResumeLabel || "your saved profile"}</span>
                </p>
              </div>
            </div>

            {hasSavedQualifications && (
              <Button
                size="sm"
                onClick={onRunAiCheck}
                disabled={isCheckingAi}
                className="gap-1.5 rounded-full px-4 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" /> Run AI fit check
              </Button>
            )}
          </div>

          <KeywordMatchGrid matched={quickFit.matchedKeywords} missing={quickFit.missingKeywords} />
        </div>
      )}

      {/* No saved resume yet fallback */}
      {!hasSavedQualifications && !aiFit && !isCheckingAi && (
        <div className="panel-quiet space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionLabel>Check fit against your resume</SectionLabel>
            <Link href="/resumes" className="text-xs font-semibold text-[#ff7a45] hover:underline">
              Upload saved resume →
            </Link>
          </div>
          <Textarea
            rows={4}
            value={adHocResume}
            onChange={e => onAdHocChange(e.target.value)}
            placeholder="Paste your resume text here to run an instant AI fit analysis for this role…"
            className="rounded-xl border-white/12 bg-white/[0.03] text-xs"
          />
          <Button
            size="sm"
            onClick={onRunAiCheck}
            disabled={isCheckingAi || adHocResume.trim().length < 50}
            className="gap-1.5 rounded-full px-4 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" /> Analyze my fit
          </Button>
        </div>
      )}

      {/* Role Description */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <SectionLabel>About the role</SectionLabel>
          <span className="text-[11px] capitalize text-zinc-500">Source: {listing.source}</span>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5 text-[13.5px] leading-relaxed whitespace-pre-wrap text-zinc-300">
          {listing.descriptionText}
        </div>
      </div>
    </div>
  );
}

export default function JobBoard() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const resumes = trpc.resumes.list.useQuery();

  const [selectedResumeId, setSelectedResumeId] = useState<string>("auto");
  const [searchInput, setSearchInput] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [sortByFit, setSortByFit] = useState(true);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [adHocResume, setAdHocResume] = useState("");
  const [fitCache, setFitCache] = useState<Record<string, DeepFitResult>>({});
  const [checkingKey, setCheckingKey] = useState<string | null>(null);
  const [checkErrors, setCheckErrors] = useState<Record<string, string>>({});

  const board = trpc.jobs.searchExternal.useQuery(
    {
      query: submittedQuery,
      remoteOnly,
      limit: 40,
      resumeId: selectedResumeId !== "auto" ? selectedResumeId : undefined,
    },
    { staleTime: 180_000, refetchOnWindowFocus: false }
  );

  const deepCheck = trpc.jobs.checkListingFit.useMutation();

  const hasSavedQualifications = (resumes.data?.length ?? 0) > 0 || Boolean(board.data?.hasResumeContext);

  const createJob = trpc.jobs.create.useMutation({
    onSuccess: result => {
      setImportingId(null);
      utils.jobs.list.invalidate();
      utils.dashboard.summary.invalidate();
      toast.success("Saved to Target roles");
      navigate(`/jobs/${result.id}`);
    },
    onError: e => {
      setImportingId(null);
      toast.error(e.message);
    },
  });

  const listings = useMemo(() => {
    const raw = board.data?.jobs ?? [];
    if (!sortByFit || !board.data?.hasResumeContext) return raw;
    return [...raw].sort((a, b) => (b.fit?.score ?? -1) - (a.fit?.score ?? -1));
  }, [board.data, sortByFit]);

  useEffect(() => {
    if (listings.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !listings.some(l => l.id === selectedId)) {
      setSelectedId(listings[0].id);
    }
  }, [listings, selectedId]);

  const activeListing = useMemo(
    () => listings.find(j => j.id === selectedId) ?? listings[0] ?? null,
    [listings, selectedId]
  );

  const cacheKeyFor = (listingId: string) => `${listingId}:${selectedResumeId}`;

  const triggerAiFit = (listing: ExternalJob) => {
    const key = cacheKeyFor(listing.id);
    if (fitCache[key]) return;
    if (!hasSavedQualifications && adHocResume.trim().length < 50) {
      toast.error("Paste at least 50 characters of your resume text first.");
      return;
    }
    setCheckingKey(key);
    setCheckErrors(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    deepCheck.mutate(
      {
        resumeId: hasSavedQualifications && selectedResumeId !== "auto" ? selectedResumeId : undefined,
        resumeText: hasSavedQualifications ? undefined : adHocResume.trim(),
        jobTitle: listing.title,
        companyName: listing.companyName,
        jobDescription: listing.descriptionText,
      },
      {
        onSuccess: res => {
          setFitCache(prev => ({ ...prev, [key]: res }));
          setCheckingKey(curr => (curr === key ? null : curr));
        },
        onError: err => {
          setCheckErrors(prev => ({ ...prev, [key]: err.message }));
          setCheckingKey(curr => (curr === key ? null : curr));
          toast.error(err.message);
        },
      }
    );
  };

  const selectListing = (listing: ExternalJob, openMobile = false) => {
    setSelectedId(listing.id);
    if (openMobile) setMobileOpen(true);
    if (hasSavedQualifications) {
      triggerAiFit(listing);
    }
  };

  const runSearch = (q?: string) => {
    const next = (q ?? searchInput).trim();
    if (q !== undefined) setSearchInput(q);
    setSubmittedQuery(next);
  };

  const activeKey = activeListing ? cacheKeyFor(activeListing.id) : "";
  const activeAiFit = activeKey ? fitCache[activeKey] : undefined;
  const activeChecking = Boolean(activeKey && checkingKey === activeKey);
  const activeError = activeKey ? checkErrors[activeKey] : undefined;

  return (
    <AppShell wide>
      <PageHeader
        eyebrow="Job Console"
        title="Live job board"
        description="Explore real public openings and get instant AI fit insights tailored to your resume."
        actions={
          (resumes.data?.length ?? 0) > 0 ? (
            <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
              <SelectTrigger className="h-9 min-w-[215px] rounded-full border-white/12 bg-white/[0.04] text-xs font-medium text-zinc-200">
                <SelectValue placeholder="Match using resume…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Matching: Auto (active resume)</SelectItem>
                {(resumes.data ?? []).map(r => (
                  <SelectItem key={r.id} value={r.id}>
                    Matching: {r.versionLabel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Link href="/resumes">
              <Button variant="outline" size="sm" className="rounded-full px-4 text-xs">
                Upload resume for auto-fit
              </Button>
            </Link>
          )
        }
      />

      {/* Filter Ribbon */}
      <div className="panel mb-5 p-3.5 sm:px-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form
            className="flex flex-1 items-center gap-2"
            onSubmit={e => {
              e.preventDefault();
              runSearch();
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <Input
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                placeholder="Search title, skill, or company…"
                className="h-9 rounded-full border-white/12 bg-white/[0.04] pl-10 text-xs"
              />
            </div>
            <Button type="submit" size="sm" disabled={board.isFetching} className="h-9 rounded-full px-4 text-xs">
              {board.isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Search"}
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRemoteOnly(v => !v)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                remoteOnly
                  ? "border-[#ff5a1f]/50 bg-[#ff5a1f]/15 text-[#ff8a5c]"
                  : "border-white/12 bg-white/[0.03] text-zinc-400 hover:text-white"
              )}
            >
              <Globe className="h-3 w-3" /> Remote
            </button>
            <button
              type="button"
              onClick={() => setSortByFit(v => !v)}
              disabled={!board.data?.hasResumeContext}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors disabled:opacity-40",
                sortByFit && board.data?.hasResumeContext
                  ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-300"
                  : "border-white/12 bg-white/[0.03] text-zinc-400 hover:text-white"
              )}
            >
              Best fit first
            </button>
            {board.data && (
              <span className="px-2 text-xs text-zinc-400">
                <strong className="font-semibold text-white">{listings.length}</strong> roles
              </span>
            )}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 scroll-thin">
          <button
            type="button"
            onClick={() => runSearch("")}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors",
              !submittedQuery ? "bg-white text-zinc-950" : "text-zinc-400 hover:bg-white/[0.06] hover:text-white"
            )}
          >
            All roles
          </button>
          {QUICK_TOPICS.map(topic => {
            const active = submittedQuery.toLowerCase() === topic.toLowerCase();
            return (
              <button
                key={topic}
                type="button"
                onClick={() => runSearch(topic)}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors",
                  active
                    ? "bg-[#ff5a1f] text-white font-semibold"
                    : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                )}
              >
                {topic}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Master–Detail Split Console */}
      {board.isLoading ? (
        <LoadingBlock label="Loading live opportunities" />
      ) : board.error ? (
        <ErrorNote>{board.error.message}</ErrorNote>
      ) : listings.length === 0 ? (
        <div className="panel p-10 text-center">
          <p className="text-sm text-zinc-400">No job listings matched “{submittedQuery}”.</p>
          <Button variant="outline" size="sm" className="mt-3 rounded-full" onClick={() => runSearch("")}>
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
          {/* Left Pane: Scannable Job Stream */}
          <div className="space-y-2 lg:max-h-[calc(100vh-230px)] lg:overflow-y-auto lg:pr-1.5 scroll-thin">
            {listings.map(listing => {
              const selected = activeListing?.id === listing.id;
              const cachedFit = fitCache[cacheKeyFor(listing.id)];
              const score = cachedFit?.overallScore ?? listing.fit?.score ?? null;
              const verdict = listing.fit?.verdict;
              const badge = verdict ? FIT_BADGE[verdict] : null;
              const isRowChecking = checkingKey === cacheKeyFor(listing.id);

              return (
                <button
                  key={listing.id}
                  type="button"
                  onClick={() => {
                    const isNarrow = typeof window !== "undefined" && window.innerWidth < 1024;
                    selectListing(listing, isNarrow);
                  }}
                  className={cn(
                    "group w-full rounded-2xl border p-4 text-left transition-all",
                    selected
                      ? "border-[#ff5a1f]/60 bg-[#ff5a1f]/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                      : "border-white/[0.08] bg-[#12141c] hover:border-white/20 hover:bg-[#171a24]"
                  )}
                >
                  <div className="flex items-start gap-3">
                    <CompanyLogo name={listing.companyName} logoUrl={listing.companyLogo} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-[13.5px] font-bold leading-snug text-white group-hover:text-[#ff8a5c]">
                          {listing.title}
                        </h3>
                        {score !== null && badge && (
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold",
                              badge.cls
                            )}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", badge.dot)} />
                            {score}%
                          </span>
                        )}
                      </div>

                      <div className="mt-1 truncate text-xs text-zinc-400">
                        <span className="font-medium text-zinc-200">{listing.companyName}</span>
                        {" · "}
                        {listing.location}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {listing.remote && (
                            <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                              Remote
                            </span>
                          )}
                          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10.5px] capitalize text-zinc-300">
                            {listing.seniority}
                          </span>
                          {(listing.fit?.matchedKeywords ?? []).slice(0, 2).map(skill => (
                            <span key={skill} className="rounded-md bg-[#ff5a1f]/12 px-1.5 py-0.5 text-[10.5px] text-[#ff9b73]">
                              {skill}
                            </span>
                          ))}
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#ff7a45]">
                          {isRowChecking ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : cachedFit ? (
                            "AI Ready"
                          ) : (
                            <>
                              Check fit <ChevronRight className="h-3 w-3" />
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Pane: Interactive Role Console (Desktop) */}
          {activeListing && (
            <div className="panel hidden p-6 lg:sticky lg:top-6 lg:block lg:max-h-[calc(100vh-140px)] lg:overflow-y-auto scroll-thin">
              <RoleConsoleBody
                listing={activeListing}
                aiFit={activeAiFit}
                isCheckingAi={activeChecking}
                aiError={activeError}
                hasSavedQualifications={hasSavedQualifications}
                activeResumeLabel={board.data?.activeResumeLabel ?? null}
                adHocResume={adHocResume}
                onAdHocChange={setAdHocResume}
                onRunAiCheck={() => triggerAiFit(activeListing)}
                isSavingRole={importingId === activeListing.id && createJob.isPending}
                onSaveRole={() => {
                  setImportingId(activeListing.id);
                  createJob.mutate({
                    companyName: activeListing.companyName,
                    jobTitle: activeListing.title,
                    seniority: activeListing.seniority,
                    jobDescription: activeListing.descriptionText,
                  });
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile / Tablet Role Drawer */}
      <Dialog open={mobileOpen && !!activeListing} onOpenChange={open => !open && setMobileOpen(false)}>
        <DialogContent className="panel max-h-[90vh] max-w-2xl overflow-y-auto border-white/15 p-5 scroll-thin lg:hidden">
          <DialogHeader className="sr-only">
            <DialogTitle>{activeListing?.title ?? "Role details"}</DialogTitle>
          </DialogHeader>
          {activeListing && (
            <RoleConsoleBody
              listing={activeListing}
              aiFit={activeAiFit}
              isCheckingAi={activeChecking}
              aiError={activeError}
              hasSavedQualifications={hasSavedQualifications}
              activeResumeLabel={board.data?.activeResumeLabel ?? null}
              adHocResume={adHocResume}
              onAdHocChange={setAdHocResume}
              onRunAiCheck={() => triggerAiFit(activeListing)}
              isSavingRole={importingId === activeListing.id && createJob.isPending}
              onSaveRole={() => {
                setImportingId(activeListing.id);
                createJob.mutate({
                  companyName: activeListing.companyName,
                  jobTitle: activeListing.title,
                  seniority: activeListing.seniority,
                  jobDescription: activeListing.descriptionText,
                });
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
