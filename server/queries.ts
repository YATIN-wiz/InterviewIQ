import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { getDb } from "./db";
import {
  answerEvaluations,
  candidateFacts,
  candidateProfiles,
  candidateProjects,
  consentRecords,
  interviewBlueprints,
  interviewContextSnapshots,
  interviewReports,
  interviewSessions,
  interviewTurns,
  jobCompetencies,
  jobProfiles,
  projectSources,
  reportFindings,
  resumes,
  sourceSnapshots,
  type CandidateProfile,
  type BlueprintPlan,
} from "../drizzle/schema";

async function db() {
  const instance = await getDb();
  if (!instance) throw new Error("Database is not available.");
  return instance;
}

export const POLICY_VERSION = "consent-v1";

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

export async function getProfile(userId: number): Promise<CandidateProfile | null> {
  const d = await db();
  const [profile] = await d.select().from(candidateProfiles).where(eq(candidateProfiles.userId, userId)).limit(1);
  return profile ?? null;
}

export async function requireProfile(userId: number): Promise<CandidateProfile> {
  const profile = await getProfile(userId);
  if (!profile) throw new Error("Complete your candidate profile first.");
  return profile;
}

export async function upsertProfile(
  userId: number,
  data: {
    displayName: string;
    headline?: string | null;
    locationText?: string | null;
    careerBackground?: string | null;
    skills?: string[];
    goals?: string | null;
    interviewPreferences?: Record<string, unknown>;
  }
): Promise<CandidateProfile> {
  const d = await db();
  const existing = await getProfile(userId);
  if (existing) {
    await d
      .update(candidateProfiles)
      .set({
        displayName: data.displayName,
        headline: data.headline ?? null,
        locationText: data.locationText ?? null,
        careerBackground: data.careerBackground ?? null,
        skills: data.skills ?? [],
        goals: data.goals ?? null,
        interviewPreferences: data.interviewPreferences ?? {},
      })
      .where(eq(candidateProfiles.id, existing.id));
    return (await getProfile(userId))!;
  }
  const id = randomUUID();
  await d.insert(candidateProfiles).values({
    id,
    userId,
    displayName: data.displayName,
    headline: data.headline ?? null,
    locationText: data.locationText ?? null,
    careerBackground: data.careerBackground ?? null,
    skills: data.skills ?? [],
    goals: data.goals ?? null,
    interviewPreferences: data.interviewPreferences ?? {},
  });
  return (await getProfile(userId))!;
}

export async function ensureProfile(userId: number, fallbackName: string | null): Promise<CandidateProfile> {
  const existing = await getProfile(userId);
  if (existing) return existing;
  return upsertProfile(userId, { displayName: fallbackName?.trim() || "Candidate" });
}

export async function assertCandidateOwned(candidateId: string, userId: number): Promise<CandidateProfile> {
  const d = await db();
  const [profile] = await d.select().from(candidateProfiles).where(eq(candidateProfiles.id, candidateId)).limit(1);
  if (!profile || profile.userId !== userId) throw new Error("Candidate profile not found.");
  return profile;
}

// ---------------------------------------------------------------------------
// Resumes
// ---------------------------------------------------------------------------

export async function listResumes(candidateId: string) {
  const d = await db();
  return d.select().from(resumes).where(eq(resumes.candidateId, candidateId)).orderBy(desc(resumes.createdAt));
}

export async function getResumeForUser(resumeId: string, userId: number) {
  const d = await db();
  const [row] = await d
    .select({ resume: resumes, profile: candidateProfiles })
    .from(resumes)
    .innerJoin(candidateProfiles, eq(candidateProfiles.id, resumes.candidateId))
    .where(eq(resumes.id, resumeId))
    .limit(1);
  if (!row || row.profile.userId !== userId) return null;
  return row.resume;
}

export async function createResumeRow(data: typeof resumes.$inferInsert) {
  const d = await db();
  await d.insert(resumes).values(data);
}

export async function updateResume(resumeId: string, data: Partial<typeof resumes.$inferInsert>) {
  const d = await db();
  await d.update(resumes).set(data).where(eq(resumes.id, resumeId));
}

export async function activateResume(candidateId: string, resumeId: string) {
  const d = await db();
  await d.transaction(async tx => {
    await tx.update(resumes).set({ isActive: false }).where(eq(resumes.candidateId, candidateId));
    await tx.update(resumes).set({ isActive: true }).where(and(eq(resumes.id, resumeId), eq(resumes.candidateId, candidateId)));
  });
}

export async function deleteResume(resumeId: string, candidateId: string) {
  const d = await db();
  await d.delete(candidateFacts).where(and(eq(candidateFacts.resumeId, resumeId), eq(candidateFacts.candidateId, candidateId)));
  await d.delete(resumes).where(and(eq(resumes.id, resumeId), eq(resumes.candidateId, candidateId)));
  const remaining = await listResumes(candidateId);
  if (remaining.length > 0 && !remaining.some(r => r.isActive)) {
    await activateResume(candidateId, remaining[0].id);
  }
}

// ---------------------------------------------------------------------------
// Facts
// ---------------------------------------------------------------------------

export async function listFacts(candidateId: string, resumeId?: string) {
  const d = await db();
  const where = resumeId
    ? and(eq(candidateFacts.candidateId, candidateId), eq(candidateFacts.resumeId, resumeId))
    : eq(candidateFacts.candidateId, candidateId);
  return d.select().from(candidateFacts).where(where).orderBy(asc(candidateFacts.factType), asc(candidateFacts.createdAt));
}

export async function insertFacts(rows: Array<typeof candidateFacts.$inferInsert>) {
  if (rows.length === 0) return;
  const d = await db();
  await d.insert(candidateFacts).values(rows);
}

export async function updateFact(
  factId: string,
  candidateId: string,
  data: Partial<typeof candidateFacts.$inferInsert>
) {
  const d = await db();
  await d
    .update(candidateFacts)
    .set(data)
    .where(and(eq(candidateFacts.id, factId), eq(candidateFacts.candidateId, candidateId)));
}

export async function confirmAllFacts(candidateId: string, resumeId: string) {
  const d = await db();
  await d
    .update(candidateFacts)
    .set({ reviewStatus: "confirmed" })
    .where(
      and(
        eq(candidateFacts.candidateId, candidateId),
        eq(candidateFacts.resumeId, resumeId),
        eq(candidateFacts.reviewStatus, "unreviewed")
      )
    );
}

// ---------------------------------------------------------------------------
// Projects and sources
// ---------------------------------------------------------------------------

export async function listProjects(candidateId: string) {
  const d = await db();
  const projects = await d.select().from(candidateProjects).where(eq(candidateProjects.candidateId, candidateId)).orderBy(desc(candidateProjects.updatedAt));
  if (projects.length === 0) return [];
  const sources = await d
    .select()
    .from(projectSources)
    .where(inArray(projectSources.projectId, projects.map(p => p.id)));
  return projects.map(p => ({ ...p, sources: sources.filter(s => s.projectId === p.id) }));
}

export async function getProjectForUser(projectId: string, userId: number) {
  const d = await db();
  const [row] = await d
    .select({ project: candidateProjects, profile: candidateProfiles })
    .from(candidateProjects)
    .innerJoin(candidateProfiles, eq(candidateProfiles.id, candidateProjects.candidateId))
    .where(eq(candidateProjects.id, projectId))
    .limit(1);
  if (!row || row.profile.userId !== userId) return null;
  return row.project;
}

export async function createProject(data: typeof candidateProjects.$inferInsert) {
  const d = await db();
  await d.insert(candidateProjects).values(data);
}

export async function updateProject(projectId: string, candidateId: string, data: Partial<typeof candidateProjects.$inferInsert>) {
  const d = await db();
  await d
    .update(candidateProjects)
    .set(data)
    .where(and(eq(candidateProjects.id, projectId), eq(candidateProjects.candidateId, candidateId)));
}

export async function deleteProject(projectId: string, candidateId: string) {
  const d = await db();
  const sources = await d.select().from(projectSources).where(eq(projectSources.projectId, projectId));
  if (sources.length) {
    await d.delete(sourceSnapshots).where(inArray(sourceSnapshots.sourceId, sources.map(s => s.id)));
    await d.delete(projectSources).where(eq(projectSources.projectId, projectId));
  }
  await d.delete(candidateProjects).where(and(eq(candidateProjects.id, projectId), eq(candidateProjects.candidateId, candidateId)));
}

export async function getSourceForUser(sourceId: string, userId: number) {
  const d = await db();
  const [row] = await d
    .select({ source: projectSources, project: candidateProjects, profile: candidateProfiles })
    .from(projectSources)
    .innerJoin(candidateProjects, eq(candidateProjects.id, projectSources.projectId))
    .innerJoin(candidateProfiles, eq(candidateProfiles.id, candidateProjects.candidateId))
    .where(eq(projectSources.id, sourceId))
    .limit(1);
  if (!row || row.profile.userId !== userId) return null;
  return row;
}

export async function createSource(data: typeof projectSources.$inferInsert) {
  const d = await db();
  await d.insert(projectSources).values(data);
}

export async function updateSource(sourceId: string, data: Partial<typeof projectSources.$inferInsert>) {
  const d = await db();
  await d.update(projectSources).set(data).where(eq(projectSources.id, sourceId));
}

export async function deleteSource(sourceId: string) {
  const d = await db();
  await d.delete(sourceSnapshots).where(eq(sourceSnapshots.sourceId, sourceId));
  await d.delete(projectSources).where(eq(projectSources.id, sourceId));
}

export async function insertSnapshot(data: typeof sourceSnapshots.$inferInsert) {
  const d = await db();
  await d.insert(sourceSnapshots).values(data);
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

export async function listJobs(userId: number) {
  const d = await db();
  return d.select().from(jobProfiles).where(eq(jobProfiles.userId, userId)).orderBy(desc(jobProfiles.updatedAt));
}

export async function getJobForUser(jobId: string, userId: number) {
  const d = await db();
  const [job] = await d.select().from(jobProfiles).where(eq(jobProfiles.id, jobId)).limit(1);
  if (!job || job.userId !== userId) return null;
  const competencies = await d
    .select()
    .from(jobCompetencies)
    .where(eq(jobCompetencies.jobProfileId, jobId))
    .orderBy(asc(jobCompetencies.priority), asc(jobCompetencies.sortOrder));
  return { ...job, competencies };
}

export async function createJob(data: typeof jobProfiles.$inferInsert) {
  const d = await db();
  await d.insert(jobProfiles).values(data);
}

export async function updateJob(jobId: string, data: Partial<typeof jobProfiles.$inferInsert>) {
  const d = await db();
  await d.update(jobProfiles).set(data).where(eq(jobProfiles.id, jobId));
}

export async function replaceCompetencies(jobId: string, rows: Array<Omit<typeof jobCompetencies.$inferInsert, "jobProfileId">>) {
  const d = await db();
  await d.transaction(async tx => {
    await tx.delete(jobCompetencies).where(eq(jobCompetencies.jobProfileId, jobId));
    if (rows.length) {
      await tx.insert(jobCompetencies).values(rows.map((row, index) => ({ ...row, jobProfileId: jobId, sortOrder: index })));
    }
  });
}

export async function updateCompetency(competencyId: string, data: Partial<typeof jobCompetencies.$inferInsert>) {
  const d = await db();
  await d.update(jobCompetencies).set(data).where(eq(jobCompetencies.id, competencyId));
}

export async function getCompetencyForUser(competencyId: string, userId: number) {
  const d = await db();
  const [row] = await d
    .select({ competency: jobCompetencies, job: jobProfiles })
    .from(jobCompetencies)
    .innerJoin(jobProfiles, eq(jobProfiles.id, jobCompetencies.jobProfileId))
    .where(eq(jobCompetencies.id, competencyId))
    .limit(1);
  if (!row || row.job.userId !== userId) return null;
  return row.competency;
}

export async function deleteJob(jobId: string, userId: number) {
  const d = await db();
  const [job] = await d.select().from(jobProfiles).where(eq(jobProfiles.id, jobId)).limit(1);
  if (!job || job.userId !== userId) throw new Error("Job profile not found.");
  const sessions = await d.select().from(interviewSessions).where(eq(interviewSessions.jobProfileId, jobId));
  if (sessions.length) throw new Error("This job profile is used by an interview session and cannot be deleted.");
  await d.delete(jobCompetencies).where(eq(jobCompetencies.jobProfileId, jobId));
  await d.delete(jobProfiles).where(eq(jobProfiles.id, jobId));
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export async function createSession(data: typeof interviewSessions.$inferInsert) {
  const d = await db();
  await d.insert(interviewSessions).values(data);
}

export async function getSessionForUser(sessionId: string, userId: number) {
  const d = await db();
  const [session] = await d.select().from(interviewSessions).where(eq(interviewSessions.id, sessionId)).limit(1);
  if (!session || session.userId !== userId) return null;
  return session;
}

export async function listSessions(userId: number) {
  const d = await db();
  const rows = await d
    .select({
      session: interviewSessions,
      jobTitle: jobProfiles.jobTitle,
      companyName: jobProfiles.companyName,
      resumeLabel: resumes.versionLabel,
      reportStatus: interviewReports.status,
      reportId: interviewReports.id,
      dimensionScores: interviewReports.dimensionScores,
      answerCount: sql<number>`(select count(*) from ${interviewTurns} where ${interviewTurns.sessionId} = ${interviewSessions.id} and ${interviewTurns.speaker} = 'candidate')`,
    })
    .from(interviewSessions)
    .innerJoin(jobProfiles, eq(jobProfiles.id, interviewSessions.jobProfileId))
    .innerJoin(resumes, eq(resumes.id, interviewSessions.resumeId))
    .leftJoin(interviewReports, eq(interviewReports.sessionId, interviewSessions.id))
    .where(eq(interviewSessions.userId, userId))
    .orderBy(desc(interviewSessions.createdAt));
  return rows;
}

export async function updateSession(sessionId: string, data: Partial<typeof interviewSessions.$inferInsert>) {
  const d = await db();
  await d.update(interviewSessions).set(data).where(eq(interviewSessions.id, sessionId));
}

export async function getBlueprint(sessionId: string) {
  const d = await db();
  const [row] = await d.select().from(interviewBlueprints).where(eq(interviewBlueprints.sessionId, sessionId)).limit(1);
  return row ?? null;
}

export async function getSnapshot(sessionId: string) {
  const d = await db();
  const [row] = await d.select().from(interviewContextSnapshots).where(eq(interviewContextSnapshots.sessionId, sessionId)).limit(1);
  return row ?? null;
}

export async function getTurns(sessionId: string) {
  const d = await db();
  return d.select().from(interviewTurns).where(eq(interviewTurns.sessionId, sessionId)).orderBy(asc(interviewTurns.turnIndex));
}

export async function getEvaluations(sessionId: string) {
  const d = await db();
  return d.select().from(answerEvaluations).where(eq(answerEvaluations.sessionId, sessionId)).orderBy(asc(answerEvaluations.createdAt));
}

export async function getReport(sessionId: string) {
  const d = await db();
  const [report] = await d.select().from(interviewReports).where(eq(interviewReports.sessionId, sessionId)).limit(1);
  if (!report) return null;
  const findings = await d
    .select()
    .from(reportFindings)
    .where(eq(reportFindings.reportId, report.id))
    .orderBy(asc(reportFindings.sortOrder));
  return { ...report, findings };
}

export async function deleteSession(sessionId: string, userId: number) {
  const d = await db();
  const session = await getSessionForUser(sessionId, userId);
  if (!session) throw new Error("Interview not found.");
  const report = await getReport(sessionId);
  if (report) await d.delete(reportFindings).where(eq(reportFindings.reportId, report.id));
  await d.delete(interviewReports).where(eq(interviewReports.sessionId, sessionId));
  await d.delete(answerEvaluations).where(eq(answerEvaluations.sessionId, sessionId));
  await d.delete(interviewTurns).where(eq(interviewTurns.sessionId, sessionId));
  await d.delete(interviewBlueprints).where(eq(interviewBlueprints.sessionId, sessionId));
  await d.delete(interviewContextSnapshots).where(eq(interviewContextSnapshots.sessionId, sessionId));
  await d.delete(interviewSessions).where(eq(interviewSessions.id, sessionId));
}

export async function planForSession(sessionId: string): Promise<BlueprintPlan | null> {
  const row = await getBlueprint(sessionId);
  return row?.planJson ?? null;
}

// ---------------------------------------------------------------------------
// Consents
// ---------------------------------------------------------------------------

export async function listConsents(userId: number) {
  const d = await db();
  return d.select().from(consentRecords).where(eq(consentRecords.userId, userId)).orderBy(desc(consentRecords.grantedAt));
}

export async function activeConsent(userId: number, type: string) {
  const d = await db();
  const [row] = await d
    .select()
    .from(consentRecords)
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.consentType, type),
        eq(consentRecords.status, "granted")
      )
    )
    .orderBy(desc(consentRecords.grantedAt))
    .limit(1);
  return row ?? null;
}

export async function grantConsent(
  userId: number,
  type: string,
  metadata: Record<string, unknown> = {}
) {
  const d = await db();
  await d
    .update(consentRecords)
    .set({ status: "revoked", revokedAt: new Date() })
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.consentType, type),
        eq(consentRecords.status, "granted")
      )
    );
  await d.insert(consentRecords).values({
    id: randomUUID(),
    userId,
    consentType: type,
    status: "granted",
    policyVersion: POLICY_VERSION,
    metadataJson: metadata,
  });
}

export async function revokeConsent(userId: number, type: string) {
  const d = await db();
  await d
    .update(consentRecords)
    .set({ status: "revoked", revokedAt: new Date() })
    .where(
      and(
        eq(consentRecords.userId, userId),
        eq(consentRecords.consentType, type),
        eq(consentRecords.status, "granted")
      )
    );
}

// ---------------------------------------------------------------------------
// Deletion
// ---------------------------------------------------------------------------

export async function deleteCandidateData(userId: number): Promise<{ sessions: number; resumes: number; projects: number; jobs: number }> {
  const d = await db();
  const profile = await getProfile(userId);
  const sessions = await d.select().from(interviewSessions).where(eq(interviewSessions.userId, userId));
  for (const session of sessions) {
    await deleteSession(session.id, userId);
  }

  let resumeCount = 0;
  let projectCount = 0;
  if (profile) {
    const projectRows = await d.select().from(candidateProjects).where(eq(candidateProjects.candidateId, profile.id));
    for (const project of projectRows) {
      await deleteProject(project.id, profile.id);
    }
    projectCount = projectRows.length;
    const resumeRows = await d.select().from(resumes).where(eq(resumes.candidateId, profile.id));
    resumeCount = resumeRows.length;
    await d.delete(candidateFacts).where(eq(candidateFacts.candidateId, profile.id));
    await d.delete(resumes).where(eq(resumes.candidateId, profile.id));
    await d.delete(candidateProfiles).where(eq(candidateProfiles.id, profile.id));
  }

  const jobs = await d.select().from(jobProfiles).where(eq(jobProfiles.userId, userId));
  for (const job of jobs) {
    await d.delete(jobCompetencies).where(eq(jobCompetencies.jobProfileId, job.id));
  }
  await d.delete(jobProfiles).where(eq(jobProfiles.userId, userId));

  await d
    .update(consentRecords)
    .set({ status: "revoked", revokedAt: new Date() })
    .where(and(eq(consentRecords.userId, userId), eq(consentRecords.status, "granted")));

  return { sessions: sessions.length, resumes: resumeCount, projects: projectCount, jobs: jobs.length };
}
