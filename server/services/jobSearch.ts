export type Seniority = "intern" | "entry" | "junior" | "mid" | "senior" | "unknown";

export type ExternalJobListing = {
  id: string;
  source: "remotive" | "arbeitnow";
  title: string;
  companyName: string;
  companyLogo: string | null;
  location: string;
  remote: boolean;
  jobType: string | null;
  salary: string | null;
  tags: string[];
  url: string;
  publishedAt: string | null;
  seniority: Seniority;
  descriptionText: string;
};

type RemotiveJob = {
  id: number | string;
  url?: string;
  title?: string;
  company_name?: string;
  company_logo?: string;
  company_logo_url?: string;
  category?: string;
  tags?: string[];
  job_type?: string;
  publication_date?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
};

type ArbeitnowJob = {
  slug?: string;
  company_name?: string;
  company_logo?: string;
  title?: string;
  description?: string;
  remote?: boolean;
  url?: string;
  tags?: string[];
  job_types?: string[];
  location?: string;
  created_at?: number;
};

const CACHE_TTL_MS = 180_000;
let arbeitnowCache: { fetchedAt: number; jobs: ExternalJobListing[] } | null = null;
const remotiveCache = new Map<string, { fetchedAt: number; jobs: ExternalJobListing[] }>();

export function clearJobSearchCache() {
  arbeitnowCache = null;
  remotiveCache.clear();
}

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|li|ul|ol|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 25_000);
}

export function inferSeniority(title: string): Seniority {
  const lower = title.toLowerCase();
  if (/\b(intern|internship|co-op)\b/.test(lower)) return "intern";
  if (/\b(new grad|graduate|entry[- ]level)\b/.test(lower)) return "entry";
  if (/\b(junior|jr\.?)\b/.test(lower)) return "junior";
  if (/\b(senior|sr\.?|staff|principal|lead|architect|head of|director)\b/.test(lower)) return "senior";
  return "mid";
}

function safeHttpUrl(raw?: string): string {
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

async function fetchRemotive(query: string): Promise<ExternalJobListing[]> {
  const cacheKey = query.toLowerCase();
  const cached = remotiveCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.jobs;
  }

  const url = new URL("https://remotive.com/api/remote-jobs");
  if (query) url.searchParams.set("search", query);
  url.searchParams.set("limit", "35");

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json", "User-Agent": "InterviewIQ-JobSearch/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw new Error(`Remotive responded with HTTP ${response.status}`);
  }
  const json = (await response.json()) as { jobs?: RemotiveJob[] };
  const mapped: ExternalJobListing[] = (json.jobs ?? [])
    .map(job => {
      const title = (job.title ?? "").trim().slice(0, 200);
      const companyName = (job.company_name ?? "").trim().slice(0, 200);
      const descriptionText = htmlToPlainText(job.description ?? "");
      const logo = safeHttpUrl(job.company_logo || job.company_logo_url) || null;
      return {
        id: `remotive:${job.id}`,
        source: "remotive" as const,
        title,
        companyName,
        companyLogo: logo,
        location: (job.candidate_required_location || "Remote").trim().slice(0, 140),
        remote: true,
        jobType: job.job_type ? job.job_type.replace(/_/g, " ") : null,
        salary: job.salary?.trim() ? job.salary.trim().slice(0, 120) : null,
        tags: [...(job.category ? [job.category] : []), ...(job.tags ?? [])].filter(Boolean).slice(0, 6),
        url: safeHttpUrl(job.url),
        publishedAt: job.publication_date ?? null,
        seniority: inferSeniority(title),
        descriptionText,
      };
    })
    .filter(j => j.title && j.companyName && j.descriptionText.length >= 80);

  remotiveCache.set(cacheKey, { fetchedAt: Date.now(), jobs: mapped });
  return mapped;
}

async function fetchArbeitnow(): Promise<ExternalJobListing[]> {
  if (arbeitnowCache && Date.now() - arbeitnowCache.fetchedAt < CACHE_TTL_MS) {
    return arbeitnowCache.jobs;
  }

  const response = await fetch("https://www.arbeitnow.com/api/job-board-api", {
    headers: { Accept: "application/json", "User-Agent": "InterviewIQ-JobSearch/1.0" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw new Error(`Arbeitnow responded with HTTP ${response.status}`);
  }
  const json = (await response.json()) as { data?: ArbeitnowJob[] };
  const mapped: ExternalJobListing[] = (json.data ?? [])
    .map((job, idx) => {
      const title = (job.title ?? "").trim().slice(0, 200);
      const companyName = (job.company_name ?? "").trim().slice(0, 200);
      const descriptionText = htmlToPlainText(job.description ?? "");
      return {
        id: `arbeitnow:${job.slug || idx}`,
        source: "arbeitnow" as const,
        title,
        companyName,
        companyLogo: safeHttpUrl(job.company_logo) || null,
        location: (job.location || (job.remote ? "Remote" : "Unspecified")).trim().slice(0, 140),
        remote: Boolean(job.remote),
        jobType: job.job_types?.[0] ?? null,
        salary: null,
        tags: (job.tags ?? []).filter(Boolean).slice(0, 6),
        url: safeHttpUrl(job.url),
        publishedAt: typeof job.created_at === "number" ? new Date(job.created_at * 1000).toISOString() : null,
        seniority: inferSeniority(title),
        descriptionText,
      };
    })
    .filter(j => j.title && j.companyName && j.descriptionText.length >= 80);

  arbeitnowCache = { fetchedAt: Date.now(), jobs: mapped };
  return mapped;
}

export async function searchLiveJobs(input: {
  query?: string;
  remoteOnly?: boolean;
  limit?: number;
}): Promise<{
  jobs: ExternalJobListing[];
  sources: { remotive: boolean; arbeitnow: boolean };
}> {
  const query = (input.query ?? "").trim();
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter(t => t.length >= 2);

  const [remotiveRes, arbeitnowRes] = await Promise.allSettled([
    fetchRemotive(query),
    fetchArbeitnow(),
  ]);

  const remotiveOk = remotiveRes.status === "fulfilled";
  const arbeitnowOk = arbeitnowRes.status === "fulfilled";

  if (!remotiveOk && !arbeitnowOk) {
    throw new Error("Could not reach the free job boards right now. Check your network connection or paste a job description manually.");
  }

  const filterAndScore = (list: ExternalJobListing[]) =>
    list
      .filter(job => (!input.remoteOnly || job.remote))
      .map(job => {
        if (terms.length === 0) return { job, score: 1 };
        const titleLower = job.title.toLowerCase();
        const tagsLower = job.tags.join(" ").toLowerCase();
        const haystack = `${titleLower} ${job.companyName.toLowerCase()} ${tagsLower} ${job.location.toLowerCase()} ${job.descriptionText.slice(0, 2000).toLowerCase()}`;
        const matchesAll = terms.every(t => haystack.includes(t));
        if (!matchesAll) return null;
        const titleHits = terms.filter(t => titleLower.includes(t)).length;
        const tagHits = terms.filter(t => tagsLower.includes(t)).length;
        return { job, score: titleHits * 3 + tagHits * 2 + 1 };
      })
      .filter((item): item is { job: ExternalJobListing; score: number } => item !== null)
      .sort((a, b) => b.score - a.score)
      .map(item => item.job);

  const cap = Math.min(60, Math.max(10, input.limit ?? 40));
  const half = Math.ceil(cap / 2);
  const remotiveJobs = remotiveOk ? filterAndScore(remotiveRes.value).slice(0, half) : [];
  const arbeitnowJobs = arbeitnowOk ? filterAndScore(arbeitnowRes.value).slice(0, half) : [];

  // Interleave results from both boards for variety
  const combined: ExternalJobListing[] = [];
  const maxLen = Math.max(remotiveJobs.length, arbeitnowJobs.length);
  for (let i = 0; i < maxLen; i++) {
    if (remotiveJobs[i]) combined.push(remotiveJobs[i]);
    if (arbeitnowJobs[i]) combined.push(arbeitnowJobs[i]);
  }

  return {
    jobs: combined.slice(0, cap),
    sources: { remotive: remotiveOk, arbeitnow: arbeitnowOk },
  };
}
