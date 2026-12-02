/**
 * End-to-end smoke test of the interview engine without the UI.
 * Usage: pnpm tsx scripts/smoke.ts
 */
import "dotenv/config";
import { readFileSync } from "fs";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../server/db";
import { candidateFacts, interviewSessions, users } from "../drizzle/schema";
import * as q from "../server/queries";
import { extractResumeFacts, extractResumeText } from "../server/services/resume";
import { parseJobDescription, matchCandidateEvidence } from "../server/services/job";
import { endInterview, generateReport, prepareInterview, startInterview, submitAnswer } from "../server/services/interview";

const log = (step: string, extra?: unknown) => console.log(`\n=== ${step}`, extra ?? "");

async function main() {
  const db = await getDb();
  if (!db) throw new Error("no db");
  const openId = `smoke-${Date.now()}`;
  await db.insert(users).values({ openId, name: "Priya Raman" });
  const [user] = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  log("user", user.id);

  const profile = await q.ensureProfile(user.id, "Priya Raman");
  await q.upsertProfile(user.id, {
    displayName: "Priya Raman",
    headline: "Backend engineer",
    skills: ["Python", "PostgreSQL", "Kafka"],
    goals: "Move into payments infrastructure",
  });

  const pdf = readFileSync("scripts/fixtures/sample_resume.pdf");
  const t0 = Date.now();
  const { text, pageCount } = await extractResumeText(pdf, "application/pdf", "resume.pdf");
  log("pdf text", { pageCount, chars: text.length, ms: Date.now() - t0 });

  const resumeId = randomUUID();
  await q.createResumeRow({
    id: resumeId,
    candidateId: profile.id,
    fileObjectKey: "private/smoke/resume.pdf",
    originalFilename: "resume.pdf",
    mimeType: "application/pdf",
    fileSize: pdf.length,
    fileSha256: "0".repeat(64),
    versionLabel: "Backend CV 2026",
    isActive: true,
    extractionStatus: "processing",
    parserVersion: "resume-v1",
  });

  const extraction = await extractResumeFacts(text);
  log("facts extracted", extraction.facts.length);
  await q.insertFacts(
    extraction.facts.map(f => ({
      id: randomUUID(),
      candidateId: profile.id,
      resumeId,
      factType: f.factType,
      subject: f.subject,
      factText: f.factText,
      sourceType: "resume",
      sourceLocator: { page: f.page ?? undefined, section: f.section, excerpt: f.excerpt },
      confidence: String(f.confidence.toFixed(3)),
      reviewStatus: "unreviewed",
      extractorVersion: "resume-v1",
    }))
  );
  await q.updateResume(resumeId, { extractionStatus: "succeeded", extractedText: text, pageCount });
  await q.confirmAllFacts(profile.id, resumeId);

  const jd = readFileSync("scripts/fixtures/sample_jd.txt", "utf8");
  const jobId = randomUUID();
  await q.createJob({
    id: jobId,
    userId: user.id,
    companyName: "Northwind Payments",
    jobTitle: "Senior Backend Engineer",
    seniority: "senior",
    jobDescription: jd,
    descriptionHash: "1".repeat(64),
    parseStatus: "processing",
  });
  const parsed = await parseJobDescription(jd, "Senior Backend Engineer", "Northwind Payments");
  log("competencies", parsed.competencies.map(c => `${c.priority}:${c.name}`).join(", "));
  const facts = await q.listFacts(profile.id, resumeId);
  const matches = await matchCandidateEvidence(parsed.competencies, facts.map(f => `[${f.factType}] ${f.subject}: ${f.factText}`).join("\n"));
  log("matches", matches.map(m => `${m.status}:${m.name}`).join(", "));
  await q.replaceCompetencies(
    jobId,
    parsed.competencies.map(c => ({
      id: randomUUID(),
      name: c.name,
      category: c.category,
      priority: c.priority,
      evidenceExcerpt: c.evidenceExcerpt,
      expectedDepth: c.expectedDepth,
      evidenceStatus: matches.find(m => m.name === c.name)?.status ?? "unknown",
      evidenceSummary: matches.find(m => m.name === c.name)?.summary ?? null,
    }))
  );
  await q.updateJob(jobId, { parseStatus: "succeeded", parsedProfile: parsed as unknown as Record<string, unknown> });

  const sessionId = randomUUID();
  await q.createSession({
    id: sessionId,
    userId: user.id,
    resumeId,
    jobProfileId: jobId,
    durationSeconds: 600,
    interviewType: "technical",
    focusAreas: ["system design", "PostgreSQL"],
    status: "draft",
    remainingTimeSeconds: 600,
  });
  const t1 = Date.now();
  await prepareInterview(sessionId, user.id);
  const plan = await q.planForSession(sessionId);
  log("blueprint ready", { ms: Date.now() - t1, opening: plan?.openingQuestion, competencies: plan?.competencies.length });

  const start = await startInterview(sessionId, user.id);
  log("opening", start.openingText);

  const answers = [
    "At Nimbus Ledger I moved the billing module into three Python services. The main design choice was an idempotency key stored in Redis with a database advisory lock as the backstop, so duplicate Kafka deliveries could not double-charge. The tricky part was partial failures between the ledger write and the event publish, so I used an outbox table and a sweeper that retried unpublished events. p95 dropped from 1.9 seconds to about 640 milliseconds.",
    "For indexing, I would look at the query plan first. On the ledger table we partitioned by month and added a composite index on account_id and created_at, which made the statement range queries use an index-only scan. I would avoid over-indexing because write amplification on a high-volume payments table matters, and I would check bloat and vacuum settings.",
    "Honestly I am less sure about exactly-once semantics. My understanding is Kafka transactions can give you exactly-once within Kafka, but once you write to Postgres you need idempotent consumers. I would probably design around at-least-once plus deduplication rather than promise exactly-once end to end.",
  ];

  for (const [i, answer] of answers.entries()) {
    const t = Date.now();
    const result = await submitAnswer({
      sessionId,
      userId: user.id,
      answerText: answer,
      answerDurationMs: 75_000,
      transcriptionConfidence: 0.92,
      sttModel: "gemini-3.5-flash-lite",
    });
    log(`turn ${i + 1} (${Date.now() - t}ms) action=${result.nextActionType} remaining=${result.remainingSeconds}`, result.spokenText);
    if (result.wrapUp) break;
  }

  const [session] = await db.select().from(interviewSessions).where(eq(interviewSessions.id, sessionId));
  if (session.status !== "completed") {
    log("ending early");
    await endInterview(sessionId, user.id);
  }
  // Report generation runs after the final turn returns, so poll like the UI does.
  let report = await q.getReport(sessionId);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline && report?.status !== "complete") {
    if (report?.status === "failed") {
      log("report failed, retrying", report.generationError);
      await generateReport(sessionId, user.id);
    }
    await new Promise(resolve => setTimeout(resolve, 3000));
    report = await q.getReport(sessionId);
  }
  log("report", {
    status: report?.status,
    version: report?.evaluatorVersion,
    dimensions: report?.dimensionScores?.map(d => `${d.key}=${d.rating ?? "n/a"}`),
    findings: report?.findings?.length,
    summary: report?.overallSummary?.slice(0, 300),
    delivery: report?.deliveryMetrics,
  });
  if (report?.status !== "complete") throw new Error("Report did not complete in time.");
  const evaluations = await q.getEvaluations(sessionId);
  const answerRubricKeys = new Set(
    evaluations.flatMap(e => (e.dimensionResults ?? []).filter(r => r.scope === "answer").map(r => r.key))
  );
  const actionTypes = new Set(evaluations.map(e => e.nextActionType).filter(Boolean));
  log("answer rubric keys", [...answerRubricKeys]);
  log("next actions used", [...actionTypes]);
  if (answerRubricKeys.size < 3) throw new Error("Answer-level rubric was not recorded per turn.");

  const factsCount = await db.select().from(candidateFacts).where(eq(candidateFacts.candidateId, profile.id));
  log("cleanup", { facts: factsCount.length });
  await q.deleteCandidateData(user.id);
  await db.delete(users).where(eq(users.id, user.id));
  console.log("\nSMOKE TEST COMPLETE");
  process.exit(0);
}

main().catch(error => {
  console.error("SMOKE FAILED", error);
  process.exit(1);
});
