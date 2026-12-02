import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeAtsDeterministic, checkAtsScore } from "./services/ats";
import { clearJobSearchCache, htmlToPlainText, inferSeniority, searchLiveJobs } from "./services/jobSearch";
import { screenResumeForRole } from "./services/readiness";
import { evaluateTrainingDrill, generateTrainingDrill } from "./services/training";

afterEach(() => {
  clearJobSearchCache();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Resume screening & training services", () => {
  it("screens a resume against a role and clamps scores/arrays", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const request = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      verdict: "shortlist",
                      overallScore: 108,
                      atsCoveragePct: 74,
                      executiveSummary: "Strong backend fundamentals with minor gaps on Kubernetes.",
                      matchedKeywords: ["Python", "PostgreSQL", "Kafka"],
                      missingKeywords: ["Kubernetes", "Terraform"],
                      bulletRewrites: [
                        {
                          currentClaim: "Built billing services",
                          issue: "Missing latency/reliability impact",
                          suggestedRewrite: "Split billing into 3 Python services, cutting p95 latency from 1.9s to 640ms.",
                        },
                      ],
                      screeningRisks: [
                        {
                          title: "Limited container orchestration evidence",
                          severity: "medium",
                          detail: "No Kubernetes deployment ownership stated.",
                          mitigationTip: "Frame Docker/CI experience and highlight transferability.",
                        },
                      ],
                      predictedQuestions: [
                        {
                          question: "How would you operate your billing services on Kubernetes with zero-downtime deploys?",
                          focusCompetency: "Kubernetes",
                          whyAsked: "Required in JD but missing on resume.",
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        })
      )
    );
    vi.stubGlobal("fetch", request);

    const res = await screenResumeForRole({
      resumeText: "Python, PostgreSQL, Kafka outbox billing pipeline",
      confirmedFactsText: "Built billing services in Python",
      jobTitle: "Senior Backend Engineer",
      companyName: "Northwind",
      seniority: "senior",
      jobDescription: "Requires Python, PostgreSQL, Kafka, and Kubernetes.",
      competencies: [{ name: "Kubernetes", priority: 1, expectedDepth: "working", evidenceStatus: "unknown" }],
    });

    expect(res.verdict).toBe("shortlist");
    expect(res.overallScore).toBe(100);
    expect(res.atsCoveragePct).toBe(74);
    expect(res.matchedKeywords).toEqual(["Python", "PostgreSQL", "Kafka"]);
    expect(res.missingKeywords).toEqual(["Kubernetes", "Terraform"]);
    expect(res.predictedQuestions).toHaveLength(1);
  });

  it("generates and grades a STAR training drill via Gemini API", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");

    const request = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        question: "Tell me about a time you resolved a high-severity production incident.",
                        focusArea: "Incident ownership",
                        whyItMatters: "Tests structured troubleshooting and accountability.",
                        checkpoints: ["Root cause isolation", "Customer mitigation", "Postmortem action"],
                        targetSeconds: 120,
                      }),
                    },
                  ],
                },
              },
            ],
          })
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        overallScore: 4.2,
                        verdict: "ready",
                        rubric: [
                          { criterion: "STAR Clarity", score: 4, note: "Clear situation and action." },
                          { criterion: "Impact", score: 4, note: "Quantified recovery time." },
                        ],
                        starBreakdown: {
                          situation: "Checkout webhook queue backed up.",
                          task: "Restore processing without duplicate charges.",
                          action: "Paused consumers and added idempotency key checks.",
                          result: "Cleared 40k events in 12 minutes.",
                        },
                        strengths: ["Specific mitigation steps"],
                        missedCheckpoints: ["Follow-up alerting improvement"],
                        upgradedAnswer: "During a checkout backlog of 40k events...",
                        followUpChallenge: "How did you verify no duplicate webhooks slipped through?",
                      }),
                    },
                  ],
                },
              },
            ],
          })
        )
      );
    vi.stubGlobal("fetch", request);

    const prompt = await generateTrainingDrill({ mode: "behavioral_star", topic: "Incident ownership" });
    expect(prompt.mode).toBe("behavioral_star");
    expect(prompt.checkpoints).toHaveLength(3);

    const feedback = await evaluateTrainingDrill({
      mode: prompt.mode,
      question: prompt.question,
      focusArea: prompt.focusArea,
      checkpoints: prompt.checkpoints,
      answerText: "Our webhook queue backed up 40k events; I added idempotency checks and drained it in 12 minutes.",
    });

    expect(feedback.overallScore).toBe(4.2);
    expect(feedback.verdict).toBe("ready");
    expect(feedback.starBreakdown.result).toContain("40k events");
  });
});

describe("Free job search integration (Remotive + Arbeitnow)", () => {
  it("strips HTML, infers seniority, and combines results from both keyless APIs", async () => {
    const request = vi.fn().mockImplementation(async (input: string) => {
      if (input.includes("remotive.com")) {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: 42,
                url: "https://remotive.com/remote-jobs/software-dev/senior-backend-42",
                title: "Senior Backend Engineer",
                company_name: "Nimbus",
                company_logo: "https://remotive.com/job/42/logo",
                category: "Software Development",
                tags: ["Python", "PostgreSQL"],
                job_type: "full_time",
                publication_date: "2026-11-20T10:00:00",
                candidate_required_location: "Worldwide",
                salary: "$140k - $165k",
                description:
                  "<p>We need a <strong>Senior Backend Engineer</strong> to build Python &amp; PostgreSQL APIs with Kafka outbox reliability.</p>",
              },
            ],
          })
        );
      }
      return new Response(
        JSON.stringify({
          data: [
            {
              slug: "junior-python-dev-acme",
              company_name: "Acme GmbH",
              title: "Junior Python Developer",
              description:
                "<ul><li>Build REST services in Python</li><li>Write integration tests and maintain Docker pipelines across services.</li></ul>",
              remote: false,
              url: "https://www.arbeitnow.com/jobs/companies/acme/junior-python-dev-acme",
              tags: ["Python", "Docker"],
              job_types: ["Full-time"],
              location: "Berlin",
              created_at: 1700000000,
            },
          ],
        })
      );
    });
    vi.stubGlobal("fetch", request);

    const all = await searchLiveJobs({ query: "Python" });
    expect(all.sources).toEqual({ remotive: true, arbeitnow: true });
    expect(all.jobs).toHaveLength(2);
    expect(all.jobs[0]).toMatchObject({
      source: "remotive",
      seniority: "senior",
      remote: true,
      companyLogo: "https://remotive.com/job/42/logo",
    });
    expect(all.jobs[0].descriptionText).toContain("Python & PostgreSQL APIs");
    expect(all.jobs[0].descriptionText).not.toContain("<strong>");
    expect(all.jobs[1]).toMatchObject({
      source: "arbeitnow",
      seniority: "junior",
      remote: false,
    });

    const remoteOnly = await searchLiveJobs({ query: "Python", remoteOnly: true });
    expect(remoteOnly.jobs).toHaveLength(1);
    expect(remoteOnly.jobs[0].source).toBe("remotive");
  });

  it("still returns results when one provider fails", async () => {
    const request = vi.fn().mockImplementation(async (input: string) => {
      if (input.includes("remotive.com")) {
        return new Response("upstream error", { status: 503 });
      }
      return new Response(
        JSON.stringify({
          data: [
            {
              slug: "staff-go-engineer",
              company_name: "Orbit",
              title: "Staff Go Engineer",
              description:
                "<p>Lead distributed Go microservices, gRPC APIs, observability, and PostgreSQL performance tuning at scale.</p>",
              remote: true,
              url: "https://www.arbeitnow.com/jobs/orbit/staff-go",
              tags: ["Go", "gRPC"],
              job_types: ["Full-time"],
              location: "Remote",
              created_at: 1700000000,
            },
          ],
        })
      );
    });
    vi.stubGlobal("fetch", request);

    const res = await searchLiveJobs({ query: "Go" });
    expect(res.sources).toEqual({ remotive: false, arbeitnow: true });
    expect(res.jobs).toHaveLength(1);
    expect(res.jobs[0].title).toBe("Staff Go Engineer");
    expect(inferSeniority("Staff Go Engineer")).toBe("senior");
    expect(htmlToPlainText("<p>Hello<br/>World</p>")).toBe("Hello\nWorld");
  });
});

describe("ATS Score Checker", () => {
  it("computes deterministic ATS score, sections, keywords, and weak phrases", () => {
    const resumeText = [
      "Priya Raman | priya@example.com | +1 555-234-5678 | https://github.com/priya",
      "Summary",
      "Backend engineer focused on resilient payment systems.",
      "Experience",
      "- Built 3 Python and PostgreSQL billing microservices, cutting p95 latency by 66%.",
      "- Architected Kafka outbox pipeline handling 120k events per day.",
      "- Responsible for maintaining Docker builds.",
      "Skills: Python, PostgreSQL, Kafka, Docker, Redis",
      "Education: B.Tech in Computer Science",
      "Projects: Ledger Reconciliation Tool",
    ].join("\n");

    const jd = "Looking for a Backend Engineer with Python, PostgreSQL, Kafka, Docker, and Kubernetes experience.";

    const res = analyzeAtsDeterministic({ resumeText, jobDescription: jd });
    expect(res.overallScore).toBeGreaterThanOrEqual(70);
    expect(res.contactSignals).toEqual({ email: true, phone: true, links: true });
    expect(res.matchedKeywords).toEqual(expect.arrayContaining(["python", "postgresql", "kafka", "docker"]));
    expect(res.missingKeywords).toContain("kubernetes");
    expect(res.weakPhrases).toContain("responsible for");
    expect(res.stats.quantifiedBullets).toBeGreaterThanOrEqual(2);
    expect(res.sectionsFound.every(s => s.found)).toBe(true);
  });

  it("works cleanly without LLM keys and enriches when Gemini is configured", async () => {
    vi.stubEnv("MANUS_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");

    const basic = await checkAtsScore({
      resumeText: "Software Engineer\nExperience\n- Built React and TypeScript dashboards reducing load time by 40%.",
    });
    expect(basic.aiSummary).toBeNull();
    expect(basic.overallScore).toBeGreaterThan(0);

    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        aiSummary: "Strong frontend impact; add testing and accessibility keywords.",
                        extraMissingKeywords: ["Vitest"],
                        extraFixes: [
                          {
                            priority: "medium",
                            title: "Include testing frameworks",
                            detail: "Mention Vitest or Playwright coverage where applicable.",
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          })
        )
      )
    );

    const enriched = await checkAtsScore({
      resumeText: "Software Engineer\nExperience\n- Built React and TypeScript dashboards reducing load time by 40%.",
      jobDescription: "React TypeScript Vitest engineer",
    });
    expect(enriched.aiSummary).toContain("Strong frontend impact");
    expect(enriched.missingKeywords.map(k => k.toLowerCase())).toContain("vitest");
  });
});
