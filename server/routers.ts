import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { createHash, randomUUID } from "crypto";
import { z } from "zod";
import { getSessionCookieOptions } from "./_core/cookies";
import { ENV } from "./_core/env";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { storagePutPrivate } from "./storage";
import * as q from "./queries";
import { extractResumeFacts, extractResumeText, PARSER_VERSION } from "./services/resume";
import { parseJobDescription, JD_PARSER_VERSION, matchCandidateEvidence } from "./services/job";
import { searchLiveJobs } from "./services/jobSearch";
import { analyzeGithubRepo, analyzePortfolioPage, ANALYZER_VERSION, assertSafeUrl, parseGithubUrl } from "./services/sources";
import { MODELS } from "./services/ai";
import { analyzeAtsDeterministic, checkAtsScore } from "./services/ats";
import { screenResumeForRole } from "./services/readiness";
import { transcribeAnswer } from "./services/speech";
import { evaluateTrainingDrill, generateTrainingDrill } from "./services/training";
import {
  DIMENSIONS,
  RUBRIC_VERSION,
  areComparable,
  endInterview,
  generateReport,
  prepareInterview,
  requestClarification,
  setInterviewPaused,
  startInterview,
  submitAnswer,
} from "./services/interview";
import type { CandidateProfile, Resume } from "../drizzle/schema";

const MAX_RESUME_BYTES = 10 * 1024 * 1024;

function bad(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

function internal(error: unknown): never {
  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: error instanceof Error ? error.message : "Something went wrong.",
  });
}

async function candidateFor(userId: number, name: string | null): Promise<CandidateProfile> {
  return q.ensureProfile(userId, name);
}

async function loadCandidateQualificationsText(
  userId: number,
  resumeId?: string
): Promise<{ text: string; label: string | null }> {
  const profile = await q.getProfile(userId);
  if (!profile) return { text: "", label: null };

  const resumes = await q.listResumes(profile.id);
  const targetResume =
    (resumeId ? resumes.find(r => r.id === resumeId) : undefined) ??
    resumes.find(r => r.isActive) ??
    resumes[0];

  const parts: string[] = [];
  let label: string | null = null;

  if (targetResume) {
    label = targetResume.versionLabel;
    const [fullResume, facts, projects] = await Promise.all([
      q.getResumeForUser(targetResume.id, userId),
      q.listFacts(profile.id, targetResume.id),
      q.listProjects(profile.id),
    ]);
    if (fullResume?.extractedText?.trim()) {
      parts.push(fullResume.extractedText.trim());
    }
    const approved = facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected");
    const usableFacts = approved.length > 0 ? approved : facts;
    if (usableFacts.length > 0) {
      parts.push(usableFacts.map(f => `${f.subject}: ${f.factText}`).join("\n"));
    }
    if (projects.length > 0) {
      parts.push(
        projects
          .map(p => `${p.name} (${(p.technologies ?? []).join(", ")}): ${p.summary}${p.candidateContribution ? ` — ${p.candidateContribution}` : ""}`)
          .join("\n")
      );
    }
  } else {
    const [facts, projects] = await Promise.all([q.listFacts(profile.id), q.listProjects(profile.id)]);
    if (facts.length > 0) parts.push(facts.map(f => `${f.subject}: ${f.factText}`).join("\n"));
    if (projects.length > 0) parts.push(projects.map(p => `${p.name}: ${p.summary}`).join("\n"));
  }

  const profileBits = [
    profile.headline,
    profile.careerBackground,
    profile.skills?.length ? `Skills: ${profile.skills.join(", ")}` : "",
    profile.goals ? `Goals: ${profile.goals}` : "",
  ].filter(Boolean);
  if (profileBits.length > 0) {
    parts.push(profileBits.join("\n"));
    if (!label) label = `${profile.displayName}'s profile`;
  }

  return { text: parts.join("\n\n").trim(), label };
}

async function extractAndStoreFacts(resumeId: string, candidateId: string, text: string) {
  const extraction = await extractResumeFacts(text);
  await q.insertFacts(
    extraction.facts.map(fact => ({
      id: randomUUID(),
      candidateId,
      resumeId,
      factType: fact.factType,
      subject: fact.subject,
      factText: fact.factText,
      sourceType: "resume",
      sourceLocator: {
        page: fact.page ?? undefined,
        section: fact.section,
        excerpt: fact.excerpt,
      },
      confidence: String(fact.confidence.toFixed(3)),
      reviewStatus: "unreviewed",
      extractorVersion: PARSER_VERSION,
    }))
  );
  for (const project of extraction.projects) {
    const projectId = randomUUID();
    await q.createProject({
      id: projectId,
      candidateId,
      resumeId,
      name: project.name,
      summary: project.summary,
      technologies: project.technologies,
      candidateContribution: project.contribution || null,
      status: "unreviewed",
    });
    await q.insertFacts([
      {
        id: randomUUID(),
        candidateId,
        resumeId,
        projectId,
        factType: "project",
        subject: project.name,
        factText: project.summary,
        sourceType: "resume",
        sourceLocator: { section: project.section },
        confidence: "0.800",
        reviewStatus: "unreviewed",
        extractorVersion: PARSER_VERSION,
      },
    ]);
  }
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // -------------------------------------------------------------------------
  // profile
  // -------------------------------------------------------------------------
  profile: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      return q.getProfile(ctx.user.id);
    }),
    save: protectedProcedure
      .input(
        z.object({
          displayName: z.string().trim().min(1).max(160),
          headline: z.string().trim().max(240).optional().nullable(),
          locationText: z.string().trim().max(160).optional().nullable(),
          careerBackground: z.string().trim().max(4000).optional().nullable(),
          skills: z.array(z.string().trim().min(1).max(60)).max(40).optional(),
          goals: z.string().trim().max(2000).optional().nullable(),
          interviewPreferences: z
            .object({
              style: z.string().max(40).optional(),
              difficulty: z.string().max(40).optional(),
              language: z.string().max(20).optional(),
            })
            .optional(),
        })
      )
      .mutation(async ({ ctx, input }) => q.upsertProfile(ctx.user.id, input)),
  }),

  // -------------------------------------------------------------------------
  // dashboard
  // -------------------------------------------------------------------------
  dashboard: router({
    summary: protectedProcedure.query(async ({ ctx }) => {
      const profile = await q.getProfile(ctx.user.id);
      const [resumeList, jobs, sessions] = await Promise.all([
        profile ? q.listResumes(profile.id) : Promise.resolve([]),
        q.listJobs(ctx.user.id),
        q.listSessions(ctx.user.id),
      ]);
      const facts = profile ? await q.listFacts(profile.id) : [];
      const projects = profile ? await q.listProjects(profile.id) : [];
      const consents = await q.listConsents(ctx.user.id);
      const completed = sessions.filter(s => s.session.status === "completed");
      return {
        profile,
        stats: {
          resumes: resumeList.length,
          activeResume: resumeList.find(r => r.isActive) ?? null,
          jobs: jobs.length,
          projects: projects.length,
          confirmedFacts: facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected").length,
          pendingFacts: facts.filter(f => f.reviewStatus === "unreviewed").length,
          sessions: sessions.length,
          completed: completed.length,
        },
        recentSessions: sessions.slice(0, 5),
        consents,
      };
    }),
  }),

  // -------------------------------------------------------------------------
  // resumes
  // -------------------------------------------------------------------------
  resumes: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const profile = await candidateFor(ctx.user.id, ctx.user.name);
      const list = await q.listResumes(profile.id);
      return list.map(r => ({ ...r, extractedText: undefined }));
    }),

    upload: protectedProcedure
      .input(
        z.object({
          filename: z.string().min(1).max(255),
          mimeType: z.string().min(1).max(120),
          versionLabel: z.string().trim().min(1).max(80),
          dataBase64: z.string().min(10),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const profile = await candidateFor(ctx.user.id, ctx.user.name);
        const allowed = /pdf|wordprocessingml|officedocument/.test(input.mimeType) || /\.(pdf|docx)$/i.test(input.filename);
        if (!allowed) bad("Upload a PDF or DOCX resume.");
        const buffer = Buffer.from(input.dataBase64, "base64");
        if (buffer.length > MAX_RESUME_BYTES) bad("Resumes must be 10 MB or smaller.");
        const sha = createHash("sha256").update(buffer).digest("hex");

        const existing = await q.listResumes(profile.id);
        if (existing.some(r => r.fileSha256 === sha)) bad("You already uploaded this exact resume. Open it from the list instead.");

        const id = randomUUID();
        let objectKey = "";
        try {
          const ext = /pdf/i.test(input.mimeType) ? "pdf" : "docx";
          if (ENV.forgeApiUrl && ENV.forgeApiKey) {
            const stored = await storagePutPrivate(
              `resumes/${profile.id}/${id}.${ext}`,
              buffer,
              input.mimeType
            );
            objectKey = stored.key;
          } else {
            objectKey = `local/resumes/${profile.id}/${id}.${ext}`;
          }
        } catch (error) {
          internal(error);
        }

        const isFirst = existing.length === 0;
        await q.createResumeRow({
          id,
          candidateId: profile.id,
          fileObjectKey: objectKey,
          originalFilename: input.filename,
          mimeType: input.mimeType,
          fileSize: buffer.length,
          fileSha256: sha,
          versionLabel: input.versionLabel,
          isActive: isFirst,
          extractionStatus: "processing",
          parserVersion: PARSER_VERSION,
        });

        try {
          const { text, pageCount } = await extractResumeText(buffer, input.mimeType, input.filename);
          await q.updateResume(id, {
            extractedText: text.slice(0, 120_000),
            pageCount,
          });
          await extractAndStoreFacts(id, profile.id, text);
          await q.updateResume(id, {
            extractionStatus: "succeeded",
            extractionError: null,
          });
        } catch (error) {
          await q.updateResume(id, {
            extractionStatus: "failed",
            extractionError: error instanceof Error ? error.message : "Extraction failed.",
          });
          return {
            id,
            extractionStatus: "failed" as const,
            error: error instanceof Error ? error.message : "Extraction failed.",
          };
        }

        const [resume] = (await q.listResumes(profile.id)).filter(r => r.id === id);
        return { id, extractionStatus: "succeeded" as const, resume: { ...resume, extractedText: undefined } };
      }),

    retryExtraction: protectedProcedure
      .input(z.object({ resumeId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        if (!resume.extractedText?.trim()) {
          bad("Original resume text was not stored for this failed upload. Delete it and upload the file again.");
        }
        await q.updateResume(resume.id, { extractionStatus: "processing", extractionError: null });
        try {
          await extractAndStoreFacts(resume.id, resume.candidateId, resume.extractedText);
          await q.updateResume(resume.id, { extractionStatus: "succeeded", extractionError: null });
          return { status: "succeeded" as const };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Extraction failed.";
          await q.updateResume(resume.id, { extractionStatus: "failed", extractionError: message });
          return { status: "failed" as const, error: message };
        }
      }),

    setActive: protectedProcedure
      .input(z.object({ resumeId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        await q.activateResume(resume.candidateId, resume.id);
        return { ok: true } as const;
      }),

    delete: protectedProcedure
      .input(z.object({ resumeId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        await q.deleteResume(resume.id, resume.candidateId);
        return { ok: true } as const;
      }),

    facts: protectedProcedure
      .input(z.object({ resumeId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        return q.listFacts(resume.candidateId, resume.id);
      }),

    updateFact: protectedProcedure
      .input(
        z.object({
          factId: z.string().uuid(),
          factType: z
            .enum(["summary", "experience", "education", "skill", "project", "achievement", "certification"])
            .optional(),
          subject: z.string().trim().min(1).max(200).optional(),
          factText: z.string().trim().min(1).max(1500).optional(),
          reviewStatus: z.enum(["unreviewed", "confirmed", "corrected", "rejected"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const profile = await candidateFor(ctx.user.id, ctx.user.name);
        const { factId, ...rest } = input;
        const patch: Record<string, unknown> = { ...rest };
        if (!rest.reviewStatus && (rest.factText || rest.subject || rest.factType)) {
          patch.reviewStatus = "corrected";
        }
        await q.updateFact(factId, profile.id, patch);
        return { ok: true } as const;
      }),

    addFact: protectedProcedure
      .input(
        z.object({
          resumeId: z.string().uuid(),
          factType: z.enum(["summary", "experience", "education", "skill", "project", "achievement", "certification"]),
          subject: z.string().trim().min(1).max(200),
          factText: z.string().trim().min(1).max(1500),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        const id = randomUUID();
        await q.insertFacts([
          {
            id,
            candidateId: resume.candidateId,
            resumeId: resume.id,
            factType: input.factType,
            subject: input.subject,
            factText: input.factText,
            sourceType: "manual",
            sourceLocator: { section: "Candidate entry" },
            confidence: "1.000",
            reviewStatus: "confirmed",
            extractorVersion: "manual-v1",
          },
        ]);
        return { id };
      }),

    confirmAllFacts: protectedProcedure
      .input(z.object({ resumeId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        await q.confirmAllFacts(resume.candidateId, resume.id);
        return { ok: true } as const;
      }),
  }),

  // -------------------------------------------------------------------------
  // projects
  // -------------------------------------------------------------------------
  projects: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const profile = await candidateFor(ctx.user.id, ctx.user.name);
      return q.listProjects(profile.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          name: z.string().trim().min(1).max(200),
          summary: z.string().trim().min(1).max(2000),
          technologies: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
          candidateContribution: z.string().trim().max(1500).optional().nullable(),
          resumeId: z.string().uuid().optional().nullable(),
          status: z.enum(["unreviewed", "confirmed", "archived"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const profile = await candidateFor(ctx.user.id, ctx.user.name);
        const id = randomUUID();
        await q.createProject({
          id,
          candidateId: profile.id,
          resumeId: input.resumeId ?? null,
          name: input.name,
          summary: input.summary,
          technologies: input.technologies ?? [],
          candidateContribution: input.candidateContribution ?? null,
          status: input.status ?? "confirmed",
        });
        return { id };
      }),

    update: protectedProcedure
      .input(
        z.object({
          projectId: z.string().uuid(),
          name: z.string().trim().min(1).max(200).optional(),
          summary: z.string().trim().min(1).max(2000).optional(),
          technologies: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
          candidateContribution: z.string().trim().max(1500).optional().nullable(),
          status: z.enum(["unreviewed", "confirmed", "archived"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await q.getProjectForUser(input.projectId, ctx.user.id);
        if (!project) bad("Project not found.");
        const { projectId, ...rest } = input;
        await q.updateProject(projectId, project.candidateId, rest);
        return { ok: true } as const;
      }),

    delete: protectedProcedure
      .input(z.object({ projectId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const project = await q.getProjectForUser(input.projectId, ctx.user.id);
        if (!project) bad("Project not found.");
        await q.deleteProject(project.id, project.candidateId);
        return { ok: true } as const;
      }),

    addSource: protectedProcedure
      .input(
        z.object({
          projectId: z.string().uuid(),
          url: z.string().trim().min(8).max(2000),
          sourceType: z.enum(["github_repo", "portfolio_url", "demo_url"]),
          accessMode: z.enum(["public", "oauth_authorized", "candidate_supplied"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await q.getProjectForUser(input.projectId, ctx.user.id);
        if (!project) bad("Project not found.");
        if (input.sourceType === "github_repo" && !parseGithubUrl(input.url)) {
          bad("Enter a GitHub repository URL like https://github.com/owner/repo.");
        }
        const safe = assertSafeUrl(input.url);
        if (input.sourceType !== "github_repo" && safe.protocol !== "https:") bad("Use an https URL.");
        const consent = await q.activeConsent(ctx.user.id, "source_access");
        if (!consent) bad("Grant source-access consent before attaching external sources.");
        const id = randomUUID();
        await q.createSource({
          id,
          projectId: project.id,
          sourceType: input.sourceType,
          canonicalUrl: safe.toString(),
          accessMode: input.accessMode ?? "public",
          status: "active",
          analysisStatus: "queued",
        });
        return { id };
      }),

    analyzeSource: protectedProcedure
      .input(z.object({ sourceId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const row = await q.getSourceForUser(input.sourceId, ctx.user.id);
        if (!row) bad("Source not found.");
        if (row.source.status === "revoked") bad("This source access was revoked. Re-attach it to analyze again.");
        await q.updateSource(row.source.id, { analysisStatus: "processing", analysisError: null });
        try {
          const analysis =
            row.source.sourceType === "github_repo"
              ? await analyzeGithubRepo(row.source.canonicalUrl)
              : await analyzePortfolioPage(row.source.canonicalUrl);
          await q.updateSource(row.source.id, {
            analysisStatus: "succeeded",
            analysisSummary: analysis.summary,
            analysisFacts: analysis.facts,
            analyzedRevision: analysis.revision,
            analyzerVersion: ANALYZER_VERSION,
            analyzedAt: new Date(),
            status: "active",
          });
          await q.insertSnapshot({
            id: randomUUID(),
            sourceId: row.source.id,
            revision: analysis.revision,
            snapshotKey: `sources/${row.source.id}/${analysis.revision}`,
            analysisStatus: "succeeded",
            analyzerVersion: ANALYZER_VERSION,
            summary: analysis.summary,
          });
          return { status: "succeeded" as const, facts: analysis.facts.length, revision: analysis.revision };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Source analysis failed.";
          await q.updateSource(row.source.id, {
            analysisStatus: "failed",
            analysisError: message,
            analyzerVersion: ANALYZER_VERSION,
          });
          return { status: "failed" as const, error: message };
        }
      }),

    revokeSource: protectedProcedure
      .input(z.object({ sourceId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const row = await q.getSourceForUser(input.sourceId, ctx.user.id);
        if (!row) bad("Source not found.");
        await q.updateSource(row.source.id, { status: "revoked" });
        return { ok: true } as const;
      }),

    deleteSource: protectedProcedure
      .input(z.object({ sourceId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const row = await q.getSourceForUser(input.sourceId, ctx.user.id);
        if (!row) bad("Source not found.");
        await q.deleteSource(row.source.id);
        return { ok: true } as const;
      }),
  }),

  // -------------------------------------------------------------------------
  // jobs
  // -------------------------------------------------------------------------
  jobs: router({
    list: protectedProcedure.query(async ({ ctx }) => q.listJobs(ctx.user.id)),

    searchExternal: protectedProcedure
      .input(
        z.object({
          query: z.string().trim().max(100).optional(),
          remoteOnly: z.boolean().optional(),
          limit: z.number().int().min(10).max(60).optional(),
          resumeId: z.string().uuid().optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        try {
          const board = await searchLiveJobs({
            query: input.query,
            remoteOnly: input.remoteOnly,
            limit: input.limit,
          });

          const { text: candidateResumeText, label: activeResumeLabel } = await loadCandidateQualificationsText(
            ctx.user.id,
            input.resumeId
          );

          const hasCandidateText = candidateResumeText.trim().length >= 30;
          const enriched = board.jobs.map(job => {
            if (!hasCandidateText) return { ...job, fit: null };
            const ats = analyzeAtsDeterministic({
              resumeText: candidateResumeText,
              jobDescription: `${job.title}\n${job.tags.join(", ")}\n${job.descriptionText}`,
            });
            const score = ats.overallScore;
            const verdict =
              score >= 75 ? ("strong" as const) : score >= 58 ? ("good" as const) : score >= 40 ? ("partial" as const) : ("low" as const);
            return {
              ...job,
              fit: {
                score,
                keywordScore: ats.breakdown.keywordScore,
                matchedKeywords: ats.matchedKeywords.slice(0, 8),
                missingKeywords: ats.missingKeywords.slice(0, 8),
                verdict,
              },
            };
          });

          return {
            jobs: enriched,
            sources: board.sources,
            hasResumeContext: hasCandidateText,
            activeResumeLabel,
          };
        } catch (error) {
          internal(error);
        }
      }),

    checkListingFit: protectedProcedure
      .input(
        z.object({
          resumeId: z.string().uuid().optional(),
          resumeText: z.string().trim().max(30_000).optional(),
          jobTitle: z.string().trim().min(1).max(200),
          companyName: z.string().trim().min(1).max(200),
          jobDescription: z.string().trim().min(20).max(25_000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const saved = await loadCandidateQualificationsText(ctx.user.id, input.resumeId);
        const resumeText = input.resumeText?.trim() || saved.text;
        if (resumeText.length < 30) {
          bad("No saved resume or profile skills found. Upload a resume or paste your qualifications.");
        }
        try {
          const analysis = await checkAtsScore({
            resumeText,
            jobDescription: `${input.jobTitle} at ${input.companyName}\n${input.jobDescription}`,
          });
          return {
            ...analysis,
            usedResumeLabel: input.resumeText?.trim() ? "Pasted resume" : (saved.label ?? "Your profile"),
          };
        } catch (error) {
          internal(error);
        }
      }),

    get: protectedProcedure
      .input(z.object({ jobId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const job = await q.getJobForUser(input.jobId, ctx.user.id);
        if (!job) bad("Job profile not found.");
        return job;
      }),

    create: protectedProcedure
      .input(
        z.object({
          companyName: z.string().trim().min(1).max(200),
          jobTitle: z.string().trim().min(1).max(200),
          seniority: z.enum(["intern", "entry", "junior", "mid", "senior", "unknown"]),
          jobDescription: z.string().trim().min(80).max(30_000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const id = randomUUID();
        const hash = createHash("sha256").update(input.jobDescription).digest("hex");
        await q.createJob({
          id,
          userId: ctx.user.id,
          companyName: input.companyName,
          jobTitle: input.jobTitle,
          seniority: input.seniority,
          jobDescription: input.jobDescription,
          descriptionHash: hash,
          parseStatus: "processing",
          parserVersion: JD_PARSER_VERSION,
        });
        try {
          const parsed = await parseJobDescription(input.jobDescription, input.jobTitle, input.companyName);
          const profile = await candidateFor(ctx.user.id, ctx.user.name);
          const [facts, projects] = await Promise.all([q.listFacts(profile.id), q.listProjects(profile.id)]);
          const approved = facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected");
          const evidenceSource = approved.length > 0 ? approved : facts;
          const evidenceText = [
            ...evidenceSource.map(f => `[${f.factType}] ${f.subject}: ${f.factText}`),
            ...projects.map(p => `[project] ${p.name}: ${p.summary}${p.candidateContribution ? ` Contribution: ${p.candidateContribution}` : ""}`),
          ].join("\n");
          const matches = evidenceText
            ? await matchCandidateEvidence(parsed.competencies, evidenceText)
            : [];
          await q.replaceCompetencies(
            id,
            parsed.competencies.map(c => ({
              id: randomUUID(),
              name: c.name,
              category: c.category,
              priority: c.priority,
              evidenceExcerpt: c.evidenceExcerpt,
              expectedDepth: c.expectedDepth,
              evidenceStatus: matches.find(m => m.name.toLowerCase() === c.name.toLowerCase())?.status ?? "unknown",
              evidenceSummary: matches.find(m => m.name.toLowerCase() === c.name.toLowerCase())?.summary ?? null,
            }))
          );
          await q.updateJob(id, {
            parsedProfile: {
              roleSummary: parsed.roleSummary,
              senioritySignal: parsed.senioritySignal,
              responsibilities: parsed.responsibilities,
              interviewPriorities: parsed.interviewPriorities,
            },
            parseStatus: "succeeded",
          });
          return { id, status: "succeeded" as const };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not analyze the job description.";
          await q.updateJob(id, { parseStatus: "failed", parseError: message });
          return { id, status: "failed" as const, error: message };
        }
      }),

    reparse: protectedProcedure
      .input(z.object({ jobId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const job = await q.getJobForUser(input.jobId, ctx.user.id);
        if (!job) bad("Job profile not found.");
        await q.updateJob(job.id, { parseStatus: "processing", parseError: null });
        try {
          const parsed = await parseJobDescription(job.jobDescription, job.jobTitle, job.companyName);
          const profile = await candidateFor(ctx.user.id, ctx.user.name);
          const [facts, projects] = await Promise.all([q.listFacts(profile.id), q.listProjects(profile.id)]);
          const approved = facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected");
          const evidenceSource = approved.length > 0 ? approved : facts;
          const evidenceText = [
            ...evidenceSource.map(f => `[${f.factType}] ${f.subject}: ${f.factText}`),
            ...projects.map(p => `[project] ${p.name}: ${p.summary}`),
          ].join("\n");
          const matches = evidenceText ? await matchCandidateEvidence(parsed.competencies, evidenceText) : [];
          await q.replaceCompetencies(
            job.id,
            parsed.competencies.map(c => ({
              id: randomUUID(),
              name: c.name,
              category: c.category,
              priority: c.priority,
              evidenceExcerpt: c.evidenceExcerpt,
              expectedDepth: c.expectedDepth,
              evidenceStatus: matches.find(m => m.name.toLowerCase() === c.name.toLowerCase())?.status ?? "unknown",
              evidenceSummary: matches.find(m => m.name.toLowerCase() === c.name.toLowerCase())?.summary ?? null,
            }))
          );
          await q.updateJob(job.id, {
            parsedProfile: {
              roleSummary: parsed.roleSummary,
              senioritySignal: parsed.senioritySignal,
              responsibilities: parsed.responsibilities,
              interviewPriorities: parsed.interviewPriorities,
            },
            parseStatus: "succeeded",
          });
          return { status: "succeeded" as const };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not analyze the job description.";
          await q.updateJob(job.id, { parseStatus: "failed", parseError: message });
          return { status: "failed" as const, error: message };
        }
      }),

    updateCompetency: protectedProcedure
      .input(
        z.object({
          competencyId: z.string().uuid(),
          priority: z.number().int().min(1).max(5).optional(),
          name: z.string().trim().min(1).max(200).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const competency = await q.getCompetencyForUser(input.competencyId, ctx.user.id);
        if (!competency) bad("Competency not found.");
        const { competencyId, ...rest } = input;
        await q.updateCompetency(competencyId, rest);
        return { ok: true } as const;
      }),

    delete: protectedProcedure
      .input(z.object({ jobId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        await q.deleteJob(input.jobId, ctx.user.id);
        return { ok: true } as const;
      }),
  }),

  // -------------------------------------------------------------------------
  // interviews
  // -------------------------------------------------------------------------
  interviews: router({
    prepare: protectedProcedure
      .input(
        z.object({
          resumeId: z.string().uuid(),
          jobProfileId: z.string().uuid(),
          durationSeconds: z.union([z.literal(600), z.literal(900), z.literal(1800), z.literal(2700)]),
          interviewType: z.enum(["technical", "mixed", "behavioral", "project_deep_dive"]),
          focusAreas: z.array(z.string().trim().max(60)).max(6).optional(),
          audioConsent: z.literal(true),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        if (resume.extractionStatus !== "succeeded") bad("Wait for this resume to finish extracting.");
        const facts = await q.listFacts(resume.candidateId, resume.id);
        if (!facts.some(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected")) {
          bad("Review and confirm at least one extracted fact before starting an interview.");
        }
        const job = await q.getJobForUser(input.jobProfileId, ctx.user.id);
        if (!job) bad("Job profile not found.");
        if (job.parseStatus !== "succeeded" || job.competencies.length === 0) bad("Analyze the job description first.");

        await q.grantConsent(ctx.user.id, "audio_processing", {
          scope: "voice interview transcription",
          retention: "audio not retained by default; transcript retained",
        });

        const id = randomUUID();
        await q.createSession({
          id,
          userId: ctx.user.id,
          resumeId: resume.id,
          jobProfileId: job.id,
          durationSeconds: input.durationSeconds,
          interviewType: input.interviewType,
          focusAreas: input.focusAreas ?? [],
          status: "draft",
          remainingTimeSeconds: input.durationSeconds,
          modelVersion: MODELS.main,
        });

        // Build the blueprint in the background so the request returns at once;
        // prepareInterview records any failure on the session itself.
        void prepareInterview(id, ctx.user.id).catch(() => undefined);
        return { sessionId: id, status: "preparing" as const };
      }),

    retryPrepare: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const session = await q.getSessionForUser(input.sessionId, ctx.user.id);
        if (!session) bad("Interview not found.");
        if (session.status !== "failed") bad("Only a failed preparation can be retried.");
        void prepareInterview(session.id, ctx.user.id).catch(() => undefined);
        return { status: "preparing" as const };
      }),

    get: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        let session = await q.getSessionForUser(input.sessionId, ctx.user.id);
        if (!session) bad("Interview not found.");
        if (session.status === "preparing" && Date.now() - new Date(session.updatedAt).getTime() > 3 * 60 * 1000) {
          await q.updateSession(session.id, {
            status: "failed",
            preparationError: "Preparation took too long and was stopped. Retry to rebuild the blueprint.",
          });
          session = (await q.getSessionForUser(input.sessionId, ctx.user.id))!;
        }
        const [job, blueprint, turns] = await Promise.all([
          q.getJobForUser(session.jobProfileId, ctx.user.id),
          q.getBlueprint(session.id),
          q.getTurns(session.id),
        ]);
        return {
          session,
          job: job ? { id: job.id, jobTitle: job.jobTitle, companyName: job.companyName, seniority: job.seniority } : null,
          plan: blueprint?.planJson ?? null,
          turns,
        };
      }),

    start: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await startInterview(input.sessionId, ctx.user.id);
        } catch (error) {
          internal(error);
        }
      }),

    transcribe: protectedProcedure
      .input(
        z.object({
          sessionId: z.string().uuid(),
          audioBase64: z.string().min(100),
          mimeType: z.string().min(3).max(60),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const session = await q.getSessionForUser(input.sessionId, ctx.user.id);
        if (!session) bad("Interview not found.");
        const buffer = Buffer.from(input.audioBase64, "base64");
        try {
          return await transcribeAnswer(buffer, input.mimeType);
        } catch (error) {
          internal(error);
        }
      }),

    submitAnswer: protectedProcedure
      .input(
        z.object({
          sessionId: z.string().uuid(),
          answerText: z.string().trim().min(1).max(8000),
          answerDurationMs: z.number().int().min(0).max(900_000).optional(),
          transcriptionConfidence: z.number().min(0).max(1).optional().nullable(),
          sttModel: z.string().max(60).optional().nullable(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await submitAnswer({ ...input, userId: ctx.user.id });
        } catch (error) {
          internal(error);
        }
      }),

    clarify: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await requestClarification(input.sessionId, ctx.user.id);
        } catch (error) {
          internal(error);
        }
      }),

    setPaused: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid(), paused: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await setInterviewPaused(input.sessionId, ctx.user.id, input.paused);
        } catch (error) {
          internal(error);
        }
      }),

    end: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        try {
          await endInterview(input.sessionId, ctx.user.id);
          return { ok: true } as const;
        } catch (error) {
          internal(error);
        }
      }),

    retryReport: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const session = await q.getSessionForUser(input.sessionId, ctx.user.id);
        if (!session) bad("Interview not found.");
        // Regeneration can take a while; the report screen polls its status.
        void generateReport(input.sessionId, ctx.user.id).catch(error => {
          console.error("[report] regeneration failed", error);
        });
        return { ok: true } as const;
      }),

    abandon: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const session = await q.getSessionForUser(input.sessionId, ctx.user.id);
        if (!session) bad("Interview not found.");
        if (session.status === "live" || session.status === "ready") {
          await q.updateSession(session.id, { status: "abandoned", endedAt: new Date() });
        }
        return { ok: true } as const;
      }),

    delete: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        await q.deleteSession(input.sessionId, ctx.user.id);
        return { ok: true } as const;
      }),
  }),

  // -------------------------------------------------------------------------
  // reports and history
  // -------------------------------------------------------------------------
  reports: router({
    get: protectedProcedure
      .input(z.object({ sessionId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const session = await q.getSessionForUser(input.sessionId, ctx.user.id);
        if (!session) bad("Interview not found.");
        const [job, report, turns, evaluations, plan, snapshot, resume] = await Promise.all([
          q.getJobForUser(session.jobProfileId, ctx.user.id),
          q.getReport(session.id),
          q.getTurns(session.id),
          q.getEvaluations(session.id),
          q.planForSession(session.id),
          q.getSnapshot(session.id),
          q.getResumeForUser(session.resumeId, ctx.user.id),
        ]);
        const evaluationByTurn = new Map(evaluations.map(e => [e.turnId, e]));
        return {
          session,
          job: job ? { jobTitle: job.jobTitle, companyName: job.companyName, seniority: job.seniority } : null,
          resumeLabel: resume?.versionLabel ?? null,
          report,
          turns: turns.map(t => ({
            ...t,
            evaluation: evaluationByTurn.get(t.id) ?? null,
          })),
          dimensions: DIMENSIONS,
          plan,
          sourceRevisions: snapshot?.sourceRevisionMap ?? null,
          rubricVersion: RUBRIC_VERSION,
        };
      }),

    history: protectedProcedure.query(async ({ ctx }) => {
      const rows = await q.listSessions(ctx.user.id);
      return rows.map(row => ({
        id: row.session.id,
        status: row.session.status,
        jobTitle: row.jobTitle,
        companyName: row.companyName,
        interviewType: row.session.interviewType,
        durationSeconds: row.session.durationSeconds,
        resumeLabel: row.resumeLabel,
        createdAt: row.session.createdAt,
        startedAt: row.session.startedAt,
        endedAt: row.session.endedAt,
        jobProfileId: row.session.jobProfileId,
        reportStatus: row.reportStatus,
        reportId: row.reportId,
        dimensionScores: row.dimensionScores ?? [],
        answerCount: Number(row.answerCount ?? 0),
      }));
    }),

    compare: protectedProcedure
      .input(z.object({ baseSessionId: z.string().uuid(), targetSessionId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const [a, b] = await Promise.all([
          q.getSessionForUser(input.baseSessionId, ctx.user.id),
          q.getSessionForUser(input.targetSessionId, ctx.user.id),
        ]);
        if (!a || !b) bad("Interview not found.");
        const [reportA, reportB] = await Promise.all([q.getReport(a.id), q.getReport(b.id)]);
        if (!reportA || !reportB || reportA.status !== "complete" || reportB.status !== "complete") {
          bad("Both interviews need a completed report before comparison.");
        }
        const comparability = areComparable(
          { jobProfileId: a.jobProfileId, interviewType: a.interviewType, durationSeconds: a.durationSeconds, rubricVersion: reportA.evaluatorVersion?.split("/")[0] },
          { jobProfileId: b.jobProfileId, interviewType: b.interviewType, durationSeconds: b.durationSeconds, rubricVersion: reportB.evaluatorVersion?.split("/")[0] }
        );
        const deltas = DIMENSIONS.map(dim => {
          const left = reportA.dimensionScores?.find(d => d.key === dim.key)?.rating ?? null;
          const right = reportB.dimensionScores?.find(d => d.key === dim.key)?.rating ?? null;
          return {
            key: dim.key,
            name: dim.name,
            base: left,
            target: right,
            delta: left != null && right != null ? Number((right - left).toFixed(2)) : null,
          };
        });
        return { comparable: comparability.comparable, reason: comparability.reason, deltas };
      }),
  }),

  // -------------------------------------------------------------------------
  // consents and data controls
  // -------------------------------------------------------------------------
  consents: router({
    list: protectedProcedure.query(async ({ ctx }) => q.listConsents(ctx.user.id)),
    grant: protectedProcedure
      .input(z.object({ consentType: z.enum(["audio_processing", "source_access", "model_improvement_opt_in"]) }))
      .mutation(async ({ ctx, input }) => {
        await q.grantConsent(ctx.user.id, input.consentType, {});
        return { ok: true } as const;
      }),
    revoke: protectedProcedure
      .input(z.object({ consentType: z.enum(["audio_processing", "source_access", "model_improvement_opt_in"]) }))
      .mutation(async ({ ctx, input }) => {
        await q.revokeConsent(ctx.user.id, input.consentType);
        return { ok: true } as const;
      }),
  }),

  data: router({
    deleteAll: protectedProcedure.mutation(async ({ ctx }) => {
      const result = await q.deleteCandidateData(ctx.user.id);
      return { ok: true as const, ...result };
    }),
  }),

  // -------------------------------------------------------------------------
  // resume screening & readiness check
  // -------------------------------------------------------------------------
  readiness: router({
    screen: protectedProcedure
      .input(
        z.object({
          resumeId: z.string().uuid(),
          jobProfileId: z.string().uuid(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        if (resume.extractionStatus !== "succeeded") bad("Wait for this resume to finish extracting.");
        const job = await q.getJobForUser(input.jobProfileId, ctx.user.id);
        if (!job) bad("Job profile not found.");
        if (job.parseStatus !== "succeeded") bad("Analyze the job description first.");

        const [facts, projects] = await Promise.all([
          q.listFacts(resume.candidateId, resume.id),
          q.listProjects(resume.candidateId),
        ]);
        const approved = facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected");
        const usableFacts = approved.length > 0 ? approved : facts;
        const confirmedFactsText = [
          ...usableFacts.map(f => `[${f.factType}] ${f.subject}: ${f.factText}`),
          ...projects.map(p => `[project] ${p.name}: ${p.summary}${p.candidateContribution ? ` (Contribution: ${p.candidateContribution})` : ""}`),
        ].join("\n");
        const resumeText = resume.extractedText?.trim() || confirmedFactsText;
        if (!resumeText) bad("No resume text available to screen.");

        try {
          const result = await screenResumeForRole({
            resumeText,
            confirmedFactsText,
            jobTitle: job.jobTitle,
            companyName: job.companyName,
            seniority: job.seniority,
            jobDescription: job.jobDescription,
            competencies: job.competencies.map(c => ({
              name: c.name,
              priority: c.priority,
              expectedDepth: c.expectedDepth,
              evidenceStatus: c.evidenceStatus,
            })),
          });
          return {
            resumeId: resume.id,
            resumeLabel: resume.versionLabel,
            jobProfileId: job.id,
            jobTitle: job.jobTitle,
            companyName: job.companyName,
            ...result,
          };
        } catch (error) {
          internal(error);
        }
      }),
  }),

  // -------------------------------------------------------------------------
  // interactive answer training drills
  // -------------------------------------------------------------------------
  training: router({
    generate: protectedProcedure
      .input(
        z.object({
          mode: z.enum(["technical", "behavioral_star", "gap_defense", "system_design"]),
          topic: z.string().trim().max(240).optional(),
          jobProfileId: z.string().uuid().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const profile = await q.getProfile(ctx.user.id);
        const [facts, projects, job] = await Promise.all([
          profile ? q.listFacts(profile.id) : Promise.resolve([]),
          profile ? q.listProjects(profile.id) : Promise.resolve([]),
          input.jobProfileId ? q.getJobForUser(input.jobProfileId, ctx.user.id) : Promise.resolve(null),
        ]);
        const approved = facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected");
        const usableFacts = approved.length > 0 ? approved : facts;
        const candidateContext = [
          profile ? `Candidate: ${profile.displayName}${profile.headline ? ` (${profile.headline})` : ""}` : "",
          ...usableFacts.slice(0, 25).map(f => `- [${f.factType}] ${f.subject}: ${f.factText}`),
          ...projects.slice(0, 6).map(p => `- [project] ${p.name}: ${p.summary}`),
        ]
          .filter(Boolean)
          .join("\n");
        const jobContext = job
          ? [
              `Target role: ${job.jobTitle} at ${job.companyName} (${job.seniority})`,
              ...job.competencies.slice(0, 10).map(c => `- [P${c.priority}] ${c.name} (${c.evidenceStatus})`),
            ].join("\n")
          : undefined;

        try {
          return await generateTrainingDrill({
            mode: input.mode,
            topic: input.topic || undefined,
            jobContext,
            candidateContext: candidateContext || undefined,
          });
        } catch (error) {
          internal(error);
        }
      }),

    evaluate: protectedProcedure
      .input(
        z.object({
          mode: z.enum(["technical", "behavioral_star", "gap_defense", "system_design"]),
          question: z.string().trim().min(5).max(800),
          focusArea: z.string().trim().min(1).max(200),
          checkpoints: z.array(z.string().max(300)).max(8),
          answerText: z.string().trim().min(2).max(8000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const profile = await q.getProfile(ctx.user.id);
        const facts = profile ? await q.listFacts(profile.id) : [];
        const approved = facts.filter(f => f.reviewStatus === "confirmed" || f.reviewStatus === "corrected");
        const usableFacts = approved.length > 0 ? approved : facts;
        const candidateContext = usableFacts
          .slice(0, 20)
          .map(f => `- [${f.factType}] ${f.subject}: ${f.factText}`)
          .join("\n");

        try {
          return await evaluateTrainingDrill({
            ...input,
            candidateContext: candidateContext || undefined,
          });
        } catch (error) {
          internal(error);
        }
      }),

    transcribe: protectedProcedure
      .input(
        z.object({
          audioBase64: z.string().min(100),
          mimeType: z.string().min(3).max(60),
        })
      )
      .mutation(async ({ input }) => {
        const buffer = Buffer.from(input.audioBase64, "base64");
        try {
          return await transcribeAnswer(buffer, input.mimeType);
        } catch (error) {
          internal(error);
        }
      }),
  }),

  // -------------------------------------------------------------------------
  // ATS score checker
  // -------------------------------------------------------------------------
  ats: router({
    extractFile: protectedProcedure
      .input(
        z.object({
          filename: z.string().min(1).max(255),
          mimeType: z.string().min(1).max(120),
          dataBase64: z.string().min(10),
        })
      )
      .mutation(async ({ input }) => {
        const buffer = Buffer.from(input.dataBase64, "base64");
        if (buffer.length > MAX_RESUME_BYTES) bad("Resumes must be 10 MB or smaller.");
        try {
          return await extractResumeText(buffer, input.mimeType, input.filename);
        } catch (error) {
          bad(error instanceof Error ? error.message : "Could not read that file.");
        }
      }),

    getResumeText: protectedProcedure
      .input(z.object({ resumeId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const resume = await q.getResumeForUser(input.resumeId, ctx.user.id);
        if (!resume) bad("Resume not found.");
        if (resume.extractedText?.trim()) {
          return { text: resume.extractedText };
        }
        const facts = await q.listFacts(resume.candidateId, resume.id);
        return { text: facts.map(f => `${f.subject}: ${f.factText}`).join("\n") };
      }),

    analyze: protectedProcedure
      .input(
        z.object({
          resumeText: z.string().trim().min(50, "Paste or upload at least 50 characters of resume text.").max(30_000),
          jobProfileId: z.string().uuid().optional(),
          jobDescription: z.string().trim().max(25_000).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        let jd = input.jobDescription?.trim() || "";
        if (!jd && input.jobProfileId) {
          const job = await q.getJobForUser(input.jobProfileId, ctx.user.id);
          if (job) jd = job.jobDescription;
        }
        try {
          return await checkAtsScore({
            resumeText: input.resumeText,
            jobDescription: jd || undefined,
          });
        } catch (error) {
          internal(error);
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
export type ResumeSummary = Omit<Resume, "extractedText">;
