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
| Voice pipeline | Browser microphone capture → Gemini / platform speech-to-text → decision → browser speech synthesis |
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

## Run it locally

**Requirements:** Node.js 20+, pnpm 10 (`corepack enable`), Docker (or any MySQL 8 / MySQL-compatible server), and a
Google Gemini API key.

```bash
# 1. Clone and install
git clone https://github.com/YATIN-wiz/InterviewIQ.git
cd InterviewIQ
corepack enable && pnpm install

# 2. Start MySQL (matches the default DATABASE_URL in .env.example)
docker compose -f docker-compose.dev.yml up -d

# 3. Configure
cp .env.example .env
#   MANUS_JWT_SECRET=$(openssl rand -hex 32)
#   GEMINI_API_KEY=...            (from https://aistudio.google.com/apikey)
#   GEMINI_MODEL=...              (optional, default: gemini-4-hydrogen)
#   GEMINI_FAST_MODEL=...         (optional, default: gemini-3.5-flash-lite)

# 4. Create the schema (17 tables, committed migrations)
pnpm db:migrate

# 5. Run
pnpm dev            # http://localhost:3000

# 6. Sign in locally — once, in the same browser
open http://localhost:3000/api/dev/login
```

**About sign-in.** The hosted product uses Manus OAuth. For local runs, `DEV_AUTH=1` enables
`/api/dev/login`, which issues a session for a single local user. The route is only registered when
`NODE_ENV !== "production"`, `DEV_AUTH=1` and a signing secret is present, so it cannot be enabled in a
deployment. `/api/dev/logout` clears the session.

**About the model.** The interviewer is provider-independent. With `MANUS_API_KEY` set it uses the platform
route; without it, requests go straight to the Google Gemini API (`GEMINI_API_KEY`). If the primary route reports an
exhausted quota or hard rate limit, the same request is retried on the Gemini API with the same JSON schema.

**About voice.** Use Chrome, Edge or Safari and open the app on `localhost` or HTTPS — microphone access is
blocked on plain-HTTP origins. Speech-to-text uses the Gemini API when `GEMINI_API_KEY` is configured (or the
platform speech route when `MANUS_API_KEY` is set), and you can always use the **Type instead** toggle in the
interview room: it is the same session, same orchestrator and same evaluation.

### Try the product in two minutes

1. **Profile** — name, headline, a few skills.
2. **Resumes** — upload a PDF or DOCX; review the extracted facts and confirm them (the planner only uses confirmed facts).
3. **Jobs** — paste a job description; check the competencies and their evidence status.
4. **New interview** — pick resume, role, duration and emphasis, then **Begin interview** and speak.
5. **Report** — dimension ratings, evidence-linked findings, per-answer rubric and delivery metrics.
6. **History** — compare two sessions on the same role.

### Other commands

```bash
pnpm check                  # TypeScript, no emit
pnpm build                  # client bundle + server bundle
pnpm start                  # run the production build (NODE_ENV=production)
pnpm db:push                # generate + apply migrations after editing drizzle/schema.ts
npx tsx scripts/smoke.ts    # end-to-end engine test (needs a working LLM key)
```

Fixtures live in `scripts/fixtures/` (a generated sample resume PDF and a senior backend job description).

## Status

Phase 1. Video, avatars, emotion inference, recruiting workflows and institutional dashboards are explicitly out of scope.
