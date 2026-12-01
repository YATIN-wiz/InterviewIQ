# InterviewIQ — Phase 1 delivery checklist

Product north star: InterviewIQ studies the candidate and the target role before the interview, then adapts every next question to what the candidate actually says.

## 1. Identity, profile and candidate context
- [ ] Candidate can create and edit a profile: display name, headline, location, career background, skills, goals and interview preferences.
- [ ] Every candidate-owned record is reachable only by its owner (server-side authorization on every candidate-owned resource).
- [ ] Interview setup loads only approved (confirmed/corrected) candidate facts; rejected/unreviewed facts never become interview context.

## 2. Resume library and structured extraction (FR-01, FR-02, FR-03)
- [ ] Candidate can upload PDF/DOCX resumes, view them in a version list, set exactly one active version and replace/add versions; new interviews reference the selected version and past interviews keep their original resume reference.
- [ ] Upload validates file type and size, stores the original privately (object storage key only), and computes a content hash for duplicate detection.
- [ ] Extraction produces education, skills, work experience, projects and certifications; each fact stores source location (page/section/excerpt) and extraction confidence.
- [ ] Extraction status is visible (queued, processing, succeeded, failed/needs_review) with a retry path on failure.
- [ ] Candidate can correct extracted facts (subject, statement, type), confirm them or reject them before they are used as interview context.

## 3. Project and external sources (FR-04, FR-05)
- [ ] Candidate can create projects with summary, technologies and a self-reported contribution, confirm or archive them, and link a resume version.
- [ ] Candidate can attach selected sources: public GitHub repository, portfolio URL, demo URL; private access requires explicit authorization and the access mode is recorded.
- [ ] Repository analysis respects access limits, excludes secrets/sensitive/binary/oversized files, ignores instructions embedded in repository text, and records the analyzed commit/revision and analyzer version.
- [ ] Repository text is never treated as proof of individual authorship; candidate-declared contribution is stored separately.
- [ ] A failed or unavailable source is disclosed and the interview falls back to resume/project description.

## 4. Job profile and competency extraction (FR-06, FR-07)
- [ ] Candidate enters job title, company, job description, seniority and interview duration.
- [ ] Job description is parsed into prioritized competencies (1–5) with category, expected depth and a supporting JD excerpt; competencies without an excerpt are marked as general role expectations.
- [ ] The original JD and the exact parsed version used for the interview are both retained.

## 5. Interview blueprint and preparation (FR-08)
- [ ] Preparation matches candidate evidence to each competency as present / partial / unknown.
- [ ] A blueprint is created with coverage objectives, weighted priorities, time allocation and assessment rubrics — not a fixed question list.
- [ ] The immutable context snapshot (candidate facts, JD, source revisions, versions) is persisted when the session is prepared; later profile edits do not alter a completed interview.
- [ ] Session status transitions draft → preparing → ready → live → completed (or abandoned/failed) are persisted.

## 6. Adaptive voice interview (FR-09, FR-10, FR-11, FR-12)
- [ ] After every completed answer the system chooses a typed next action (follow-up, new topic, clarify, challenge, wrap-up) using answer content, past turns, coverage and remaining time.
- [ ] The interviewer can refer to previous candidate statements and must not repeat a question.
- [ ] Guardrails: the planner forces a topic transition when depth/time limits are reached, and a time-exhausted session moves to wrap-up and records uncovered objectives.
- [ ] Candidate hears questions (spoken AI output), answers through a microphone, sees the live transcript, and can interrupt speech.
- [ ] Session controls: pause/resume, request clarification/repetition, end early, and a text-answer fallback when voice fails.
- [ ] Only final completed transcript segments trigger assessment; partial transcripts are display-only.
- [ ] Each completed turn and state transition is persisted before the next interviewer action, so a dropped connection does not corrupt completed turns.

## 7. Turn-level and final evaluation (FR-13, FR-14, FR-15)
- [ ] Each answer is assessed against the question rubric with dimension ratings, rationale, evidence quotes, uncertainty flags, rubric version and evaluator model.
- [ ] concepts_missing distinguishes "not evidenced" from "not asked".
- [ ] The completed session produces separate dimension results (technical knowledge, project understanding, problem-solving, role relevance, communication) with rationale, strengths, gaps, question-level feedback and practice recommendations — no opaque single score.
- [ ] Report findings cite supporting turn IDs and include a specific practice action.
- [ ] Delivery metrics (words per minute, filler-word rate, answer length, transcription confidence) are reported separately from content assessment and never reduce technical scores.

## 8. History and comparison (FR-16)
- [ ] Candidate can view prior interviews with status, job, duration and report availability.
- [ ] Comparison is offered only between sessions whose configuration/rubric versions are sufficiently comparable, with a clear explanation when they are not.

## 9. Data controls, privacy and audit (FR-17)
- [ ] Explicit consent is captured before audio processing and before external source analysis, with policy version and revocation.
- [ ] Candidate can revoke future access to connected sources and request deletion of profile/session data (dependency-aware deletion, disclosed retention of minimum audit records).
- [ ] Provider keys never reach the browser; prompts, rubrics, model identifiers and parser versions are stored for audit.

## 10. Experience and reliability
- [ ] Signal Room visual direction: dark high-contrast assessment console, IBM Plex Sans/Mono, cyan waveform accents, keyboard-accessible controls.
- [ ] Every long-running operation shows processing state, and failures explain recovery with a retry.
- [ ] Voice session recovers from a transient connection/API failure without losing the transcript.
