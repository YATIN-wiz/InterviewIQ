import {
  boolean,
  decimal,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** One candidate profile per user in Phase 1. */
export const candidateProfiles = mysqlTable(
  "candidate_profiles",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: int("userId").notNull(),
    displayName: varchar("displayName", { length: 160 }).notNull(),
    headline: varchar("headline", { length: 240 }),
    locationText: varchar("locationText", { length: 160 }),
    careerBackground: text("careerBackground"),
    skills: json("skills").$type<string[]>(),
    goals: text("goals"),
    interviewPreferences: json("interviewPreferences").$type<Record<string, unknown>>(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [uniqueIndex("candidate_profiles_user_uq").on(t.userId)]
);

/** Resume versions. At most one active resume per candidate (enforced transactionally). */
export const resumes = mysqlTable(
  "resumes",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    candidateId: varchar("candidateId", { length: 36 }).notNull(),
    fileObjectKey: text("fileObjectKey").notNull(),
    originalFilename: varchar("originalFilename", { length: 255 }).notNull(),
    mimeType: varchar("mimeType", { length: 120 }).notNull(),
    fileSize: int("fileSize").notNull(),
    fileSha256: varchar("fileSha256", { length: 64 }).notNull(),
    versionLabel: varchar("versionLabel", { length: 80 }).notNull(),
    isActive: boolean("isActive").default(false).notNull(),
    extractionStatus: varchar("extractionStatus", { length: 20 }).default("queued").notNull(),
    extractionError: text("extractionError"),
    extractedText: text("extractedText"),
    pageCount: int("pageCount"),
    parserVersion: varchar("parserVersion", { length: 60 }).default("resume-v1").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [index("resumes_candidate_idx").on(t.candidateId), index("resumes_sha_idx").on(t.fileSha256)]
);

/** Candidate projects, with a candidate-declared contribution. */
export const candidateProjects = mysqlTable(
  "candidate_projects",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    candidateId: varchar("candidateId", { length: 36 }).notNull(),
    resumeId: varchar("resumeId", { length: 36 }),
    name: varchar("name", { length: 200 }).notNull(),
    summary: text("summary").notNull(),
    technologies: json("technologies").$type<string[]>(),
    candidateContribution: text("candidateContribution"),
    status: varchar("status", { length: 20 }).default("unreviewed").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [index("candidate_projects_candidate_idx").on(t.candidateId)]
);

/** External sources attached to a project (GitHub repo, portfolio, demo). */
export const projectSources = mysqlTable(
  "project_sources",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    projectId: varchar("projectId", { length: 36 }).notNull(),
    sourceType: varchar("sourceType", { length: 20 }).notNull(),
    canonicalUrl: text("canonicalUrl").notNull(),
    accessMode: varchar("accessMode", { length: 20 }).default("public").notNull(),
    status: varchar("status", { length: 20 }).default("active").notNull(),
    analysisStatus: varchar("analysisStatus", { length: 20 }).default("queued").notNull(),
    analysisSummary: text("analysisSummary"),
    analysisFacts: json("analysisFacts").$type<SourceAnalysisFact[]>(),
    analysisError: text("analysisError"),
    analyzedRevision: varchar("analyzedRevision", { length: 120 }),
    analyzerVersion: varchar("analyzerVersion", { length: 60 }),
    analyzedAt: timestamp("analyzedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [index("project_sources_project_idx").on(t.projectId)]
);

export type SourceAnalysisFact = {
  subject: string;
  factText: string;
  factType: string;
  sourcePath: string;
  excerpt: string;
  confidence: number;
};

/** Provenance for each analyzed revision of a source. */
export const sourceSnapshots = mysqlTable(
  "source_snapshots",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    sourceId: varchar("sourceId", { length: 36 }).notNull(),
    revision: varchar("revision", { length: 120 }).notNull(),
    snapshotKey: text("snapshotKey"),
    analysisStatus: varchar("analysisStatus", { length: 20 }).default("succeeded").notNull(),
    analyzerVersion: varchar("analyzerVersion", { length: 60 }).notNull(),
    summary: text("summary"),
    analyzedAt: timestamp("analyzedAt").defaultNow().notNull(),
  },
  t => [index("source_snapshots_source_idx").on(t.sourceId)]
);

/** Extracted candidate facts with source provenance and review state. */
export const candidateFacts = mysqlTable(
  "candidate_facts",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    candidateId: varchar("candidateId", { length: 36 }).notNull(),
    resumeId: varchar("resumeId", { length: 36 }),
    projectId: varchar("projectId", { length: 36 }),
    sourceId: varchar("sourceId", { length: 36 }),
    factType: varchar("factType", { length: 50 }).notNull(),
    subject: varchar("subject", { length: 200 }).notNull(),
    factText: text("factText").notNull(),
    sourceType: varchar("sourceType", { length: 30 }).notNull(),
    sourceLocator: json("sourceLocator").$type<{ page?: number; section?: string; excerpt?: string; path?: string }>(),
    confidence: decimal("confidence", { precision: 4, scale: 3 }),
    reviewStatus: varchar("reviewStatus", { length: 20 }).default("unreviewed").notNull(),
    extractorVersion: varchar("extractorVersion", { length: 60 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [
    index("candidate_facts_candidate_idx").on(t.candidateId),
    index("candidate_facts_resume_idx").on(t.resumeId),
  ]
);

/** Target job profiles (original JD + parsed version). */
export const jobProfiles = mysqlTable(
  "job_profiles",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: int("userId").notNull(),
    companyName: varchar("companyName", { length: 200 }).notNull(),
    jobTitle: varchar("jobTitle", { length: 200 }).notNull(),
    seniority: varchar("seniority", { length: 40 }).default("unknown").notNull(),
    jobDescription: text("jobDescription").notNull(),
    descriptionHash: varchar("descriptionHash", { length: 64 }).notNull(),
    parsedProfile: json("parsedProfile").$type<Record<string, unknown>>(),
    parserVersion: varchar("parserVersion", { length: 60 }),
    parseStatus: varchar("parseStatus", { length: 20 }).default("queued").notNull(),
    parseError: text("parseError"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [index("job_profiles_user_idx").on(t.userId)]
);

/** Prioritized competencies extracted from a job description. */
export const jobCompetencies = mysqlTable(
  "job_competencies",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    jobProfileId: varchar("jobProfileId", { length: 36 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    priority: smallint("priority").notNull(),
    evidenceExcerpt: text("evidenceExcerpt"),
    expectedDepth: varchar("expectedDepth", { length: 30 }).default("unknown").notNull(),
    evidenceStatus: varchar("evidenceStatus", { length: 20 }).default("unknown").notNull(),
    evidenceSummary: text("evidenceSummary"),
    sortOrder: int("sortOrder").default(0).notNull(),
  },
  t => [index("job_competencies_job_idx").on(t.jobProfileId)]
);

/** Interview sessions. */
export const interviewSessions = mysqlTable(
  "interview_sessions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: int("userId").notNull(),
    resumeId: varchar("resumeId", { length: 36 }).notNull(),
    jobProfileId: varchar("jobProfileId", { length: 36 }).notNull(),
    durationSeconds: int("durationSeconds").notNull(),
    interviewType: varchar("interviewType", { length: 30 }).default("mixed").notNull(),
    focusAreas: json("focusAreas").$type<string[]>(),
    status: varchar("status", { length: 20 }).default("draft").notNull(),
    preparationError: text("preparationError"),
    startedAt: timestamp("startedAt"),
    endedAt: timestamp("endedAt"),
    remainingTimeSeconds: int("remainingTimeSeconds"),
    contextVersion: varchar("contextVersion", { length: 40 }).default("ctx-v1").notNull(),
    modelVersion: varchar("modelVersion", { length: 100 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [index("sessions_user_idx").on(t.userId), index("sessions_status_idx").on(t.status)]
);

/** Immutable snapshot of the exact candidate/JD context used by a session. */
export const interviewContextSnapshots = mysqlTable(
  "interview_context_snapshots",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    sessionId: varchar("sessionId", { length: 36 }).notNull(),
    candidateContextJson: json("candidateContextJson").$type<Record<string, unknown>>().notNull(),
    jobContextJson: json("jobContextJson").$type<Record<string, unknown>>().notNull(),
    sourceRevisionMap: json("sourceRevisionMap").$type<Record<string, unknown>>(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [uniqueIndex("context_snapshot_session_uq").on(t.sessionId)]
);

/** Interview blueprint: coverage objectives, priorities, timing and rubrics. */
export const interviewBlueprints = mysqlTable(
  "interview_blueprints",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    sessionId: varchar("sessionId", { length: 36 }).notNull(),
    planJson: json("planJson").$type<BlueprintPlan>().notNull(),
    plannerModel: varchar("plannerModel", { length: 100 }).notNull(),
    plannerVersion: varchar("plannerVersion", { length: 60 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [uniqueIndex("blueprint_session_uq").on(t.sessionId)]
);

export type BlueprintCompetency = {
  id: string;
  name: string;
  category: string;
  priority: number;
  weight: number;
  evidenceStatus: "present" | "partial" | "unknown";
  evidenceSummary: string;
  objective: string;
  targetQuestions: number;
  covered: boolean;
  askedCount: number;
};

export type BlueprintPlan = {
  roleSummary: string;
  interviewStrategy: string;
  competencies: BlueprintCompetency[];
  timeBudget: { totalSeconds: number; openingSeconds: number; perTopicSeconds: number; closingSeconds: number };
  rubric: { version: string; dimensions: { key: string; name: string; description: string }[] };
  guardrails: { maxQuestionsPerCompetency: number; maxTurns: number };
  openingQuestion: string;
  coverage: { completedObjectives: string[]; missedObjectives: string[] };
};

/** Turn-by-turn transcript with provenance. */
export const interviewTurns = mysqlTable(
  "interview_turns",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    sessionId: varchar("sessionId", { length: 36 }).notNull(),
    turnIndex: int("turnIndex").notNull(),
    speaker: varchar("speaker", { length: 20 }).notNull(),
    turnType: varchar("turnType", { length: 30 }).notNull(),
    text: text("text").notNull(),
    competencyId: varchar("competencyId", { length: 64 }),
    audioObjectKey: text("audioObjectKey"),
    transcriptionConfidence: decimal("transcriptionConfidence", { precision: 4, scale: 3 }),
    sttProvider: varchar("sttProvider", { length: 60 }),
    sttModel: varchar("sttModel", { length: 60 }),
    answerDurationMs: int("answerDurationMs"),
    startedAt: timestamp("startedAt"),
    completedAt: timestamp("completedAt").defaultNow().notNull(),
    metadataJson: json("metadataJson").$type<Record<string, unknown>>(),
  },
  t => [
    uniqueIndex("turns_session_index_uq").on(t.sessionId, t.turnIndex),
    index("turns_session_idx").on(t.sessionId),
  ]
);

/** Per-answer rubric assessment. */
export const answerEvaluations = mysqlTable(
  "answer_evaluations",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    turnId: varchar("turnId", { length: 36 }).notNull(),
    sessionId: varchar("sessionId", { length: 36 }).notNull(),
    rubricVersion: varchar("rubricVersion", { length: 40 }).notNull(),
    evaluationModel: varchar("evaluationModel", { length: 100 }).notNull(),
    dimensionResults: json("dimensionResults").$type<DimensionResult[]>().notNull(),
    conceptsDemonstrated: json("conceptsDemonstrated").$type<string[]>(),
    conceptsMissing: json("conceptsMissing").$type<string[]>(),
    answerSummary: text("answerSummary"),
    uncertaintyFlags: json("uncertaintyFlags").$type<string[]>(),
    nextActionType: varchar("nextActionType", { length: 30 }),
    nextActionRationale: text("nextActionRationale"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [
    uniqueIndex("answer_eval_turn_uq").on(t.turnId),
    index("answer_eval_session_idx").on(t.sessionId),
  ]
);

export type DimensionResult = {
  key: string;
  name: string;
  rating: number | null;
  rationale: string;
  evidenceQuote: string | null;
  /** "answer" = per-answer rubric (doc 04 §11.1); "interview" = report dimension estimate. */
  scope?: "answer" | "interview";
};

/** Final evidence-backed report. */
export const interviewReports = mysqlTable(
  "interview_reports",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    sessionId: varchar("sessionId", { length: 36 }).notNull(),
    reportVersion: int("reportVersion").default(1).notNull(),
    status: varchar("status", { length: 20 }).default("queued").notNull(),
    dimensionScores: json("dimensionScores").$type<ReportDimension[]>(),
    deliveryMetrics: json("deliveryMetrics").$type<Record<string, unknown>>(),
    overallSummary: text("overallSummary"),
    coverageJson: json("coverageJson").$type<Record<string, unknown>>(),
    evaluatorVersion: varchar("evaluatorVersion", { length: 60 }),
    generationError: text("generationError"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [uniqueIndex("reports_session_uq").on(t.sessionId)]
);

export type ReportDimension = {
  key: string;
  name: string;
  rating: number | null;
  band: string;
  coverage: number;
  rationale: string;
  evidenceTurnIds: string[];
};

/** Strengths, gaps, recommendations and limitations tied to turn evidence. */
export const reportFindings = mysqlTable(
  "report_findings",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    reportId: varchar("reportId", { length: 36 }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    title: varchar("title", { length: 240 }).notNull(),
    detail: text("detail").notNull(),
    supportingTurnIds: json("supportingTurnIds").$type<string[]>(),
    practiceAction: text("practiceAction"),
    sortOrder: int("sortOrder").default(0).notNull(),
  },
  t => [index("findings_report_idx").on(t.reportId)]
);

/** Consent events (audio processing/retention, source access, model improvement). */
export const consentRecords = mysqlTable(
  "consent_records",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: int("userId").notNull(),
    consentType: varchar("consentType", { length: 40 }).notNull(),
    status: varchar("status", { length: 20 }).notNull(),
    policyVersion: varchar("policyVersion", { length: 40 }).notNull(),
    grantedAt: timestamp("grantedAt").defaultNow().notNull(),
    revokedAt: timestamp("revokedAt"),
    metadataJson: json("metadataJson").$type<Record<string, unknown>>(),
  },
  t => [index("consent_user_idx").on(t.userId)]
);

export type CandidateProfile = typeof candidateProfiles.$inferSelect;
export type Resume = typeof resumes.$inferSelect;
export type CandidateProject = typeof candidateProjects.$inferSelect;
export type ProjectSource = typeof projectSources.$inferSelect;
export type CandidateFact = typeof candidateFacts.$inferSelect;
export type JobProfile = typeof jobProfiles.$inferSelect;
export type JobCompetency = typeof jobCompetencies.$inferSelect;
export type InterviewSession = typeof interviewSessions.$inferSelect;
export type InterviewTurn = typeof interviewTurns.$inferSelect;
export type AnswerEvaluation = typeof answerEvaluations.$inferSelect;
export type InterviewReport = typeof interviewReports.$inferSelect;
export type ReportFinding = typeof reportFindings.$inferSelect;
export type ConsentRecord = typeof consentRecords.$inferSelect;
