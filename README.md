# InterviewIQ

**Voice-based, personalized mock interviews.** InterviewIQ studies the candidate and the target role before the interview, then adapts every next question to what the candidate actually says.

This repository contains the Phase-1 implementation of the product described in the product requirements, system architecture and database design specifications.

## What it does

1. **Candidate context** — profile, resume library (PDF/DOCX), structured facts with source provenance and candidate review, projects with self-declared contributions, and selected GitHub/portfolio sources.
2. **Job understanding** — a pasted job description is converted into prioritized competencies, each with a supporting JD excerpt and an expected depth.
3. **Evidence matching** — every competency is matched against the candidate's confirmed evidence as `present`, `partial` or `unknown`.
4. **Interview blueprint** — coverage objectives, weighted priorities, time budget and a rubric. It is a plan, not a question script.
5. **Adaptive voice interview** — after every completed answer the system assesses it against the rubric, then chooses a typed next action: follow-up, challenge, clarification, new topic or wrap-up. Code-level guardrails force a topic transition when depth, coverage or time limits are reached.
6. **Evidence-backed report** — separate dimension ratings (technical knowledge, project understanding, problem-solving, role relevance, communication), strengths, gaps, practice recommendations and limitations, each citing candidate turns. Delivery metrics (pace, fillers, transcription confidence) are reported separately and never change content ratings.
7. **History** — past sessions with reports, and comparison only when two sessions are genuinely comparable.

## Architecture

The implementation follows the modular-monolith architecture, mapped onto the Manus web runtime:

| Spec component | Implementation |
| --- | --- |
| Web client (React + TypeScript) | `client/` — React 19, Vite, Tailwind v4, tRPC client |
| API application (FastAPI modular monolith) | `server/` — Express + tRPC modular routers |
| PostgreSQL schema | MySQL-compatible managed database via Drizzle ORM (`drizzle/schema.ts`) |
| Interview orchestrator | `server/services/interview.ts` — durable state, coverage, timing, guardrails, turn log |
| Conversational decision service | Schema-constrained LLM calls (`server/services/ai.ts`) returning typed assessment + next action |
| Candidate context service | `server/services/resume.ts`, `server/services/sources.ts` |
| Job context service | `server/services/job.ts` |
| Voice pipeline | Browser microphone capture → platform speech-to-text (`whisper-1`) → decision → browser speech synthesis |
| Object storage | Private resume storage with signed access |

Interview state is persisted in the database at every transition; the LLM conversation window is never the source of truth. Context snapshots are immutable once an interview is prepared, so past interviews stay reproducible.

## Data model

`drizzle/schema.ts` implements the specification's entities: `candidate_profiles`, `resumes`, `candidate_projects`, `project_sources`, `source_snapshots`, `candidate_facts`, `job_profiles`, `job_competencies`, `interview_sessions`, `interview_context_snapshots`, `interview_blueprints`, `interview_turns`, `answer_evaluations`, `interview_reports`, `report_findings` and `consent_records`.

## Assessment model

There is deliberately no single opaque "employability score". Each dimension is rated from evidence, with the rationale and the supporting answer quoted in the turn evaluation. Missing concepts are recorded as *not evidenced* rather than *wrong*.

## Safety and privacy

- Provider credentials stay server-side; the browser never receives an API key.
- Resume, repository and job text is wrapped as untrusted data in every prompt; embedded instructions are ignored.
- Repository analysis is bounded: allow-listed text extensions, excluded secrets/binaries/large files, a file and character budget, and a recorded commit revision.
- Portfolio URLs are validated against private/loopback hosts (SSRF protection).
- Audio is processed for transcription and not retained by default; consent is recorded per policy version.
- Candidates can revoke source access and delete their profile, resumes, sources, transcripts, evaluations and reports.

## Development

```bash
pnpm install
pnpm dev          # development server on PORT (default 3000)
pnpm check        # TypeScript
pnpm db:migrate   # apply committed migrations
pnpm tsx scripts/smoke.ts   # end-to-end engine test against fixtures
```

Fixtures live in `scripts/fixtures/` (a generated sample resume PDF and a senior backend job description).

## Status

Phase 1. Video, avatars, emotion inference, recruiting workflows and institutional dashboards are explicitly out of scope.
