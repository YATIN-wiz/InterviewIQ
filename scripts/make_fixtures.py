from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
import os

out_dir = os.path.join(os.path.dirname(__file__), "fixtures")
os.makedirs(out_dir, exist_ok=True)
path = os.path.join(out_dir, "sample_resume.pdf")

styles = getSampleStyleSheet()
name_style = ParagraphStyle("Name", parent=styles["Title"], fontSize=20, spaceAfter=2)
contact = ParagraphStyle("Contact", parent=styles["Normal"], fontSize=9, textColor="#444444")
h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=11, spaceBefore=8, spaceAfter=3)
body = ParagraphStyle("Body", parent=styles["Normal"], fontSize=9.2, leading=12.5)
bullet = ParagraphStyle("Bullet", parent=body, leftIndent=10, bulletIndent=2)

story = [
    Paragraph("Priya Raman", name_style),
    Paragraph("Bengaluru, India | priya.raman@example.com | github.com/priyaraman", contact),
    Spacer(1, 6 * mm),
    Paragraph("SUMMARY", h2),
    Paragraph(
        "Backend-leaning full-stack engineer with 4 years building event-driven services and internal tooling. "
        "Comfortable owning a service from schema design to production observability.",
        body,
    ),
    Paragraph("EXPERIENCE", h2),
    Paragraph("<b>Senior Software Engineer</b> - Nimbus Ledger (2023 - present)", body),
    Paragraph(
        "Led the migration of a monolith billing module into three Python services on Kubernetes, cutting p95 invoice "
        "latency from 1.9s to 640ms. Designed the idempotency layer using Redis and PostgreSQL advisory locks.",
        bullet,
        bulletText="\u2022",
    ),
    Paragraph(
        "Owned the reconciliation pipeline processing about 2 million ledger entries per day with Kafka, Celery and "
        "PostgreSQL partitioning; added structured tracing with OpenTelemetry.",
        bullet,
        bulletText="\u2022",
    ),
    Paragraph("<b>Software Engineer</b> - Trailo Logistics (2021 - 2023)", body),
    Paragraph(
        "Built the driver assignment service (FastAPI, PostgreSQL, Redis) used by 40 internal operators daily.",
        bullet,
        bulletText="\u2022",
    ),
    Paragraph(
        "Introduced contract testing with Pact between three services, reducing integration regressions by roughly half.",
        bullet,
        bulletText="\u2022",
    ),
    Paragraph("PROJECTS", h2),
    Paragraph("<b>LedgerLens</b> - open-source ledger anomaly explorer", body),
    Paragraph(
        "A React and FastAPI tool that visualizes double-entry ledger imbalances. I designed the anomaly scoring "
        "heuristics and the streaming ingestion endpoint. 380 GitHub stars.",
        bullet,
        bulletText="\u2022",
    ),
    Paragraph("<b>CampusQueue</b> - university lab queue manager", body),
    Paragraph(
        "Django application used by two departments; I wrote the scheduling algorithm and the WebSocket notification layer.",
        bullet,
        bulletText="\u2022",
    ),
    Paragraph("EDUCATION", h2),
    Paragraph("B.E. Computer Science, PES University, 2021 - CGPA 8.6/10", body),
    Paragraph("CERTIFICATIONS", h2),
    Paragraph("AWS Certified Solutions Architect - Associate (2024); CKAD (2023)", body),
    Paragraph("SKILLS", h2),
    Paragraph(
        "Python, TypeScript, FastAPI, Django, PostgreSQL, Redis, Kafka, Celery, Docker, Kubernetes, Terraform, "
        "OpenTelemetry, React",
        body,
    ),
]

SimpleDocTemplate(path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm).build(story)
print("wrote", path)

jd = """Senior Backend Engineer - Payments Platform
Company: Northwind Payments | Location: Bengaluru (hybrid) | Experience: 4-7 years

About the role
Northwind Payments builds settlement and reconciliation infrastructure for mid-market merchants in India. You will own services that move money records safely at scale, working closely with product, risk and compliance.

What you will do
- Design and operate Python services that process high-volume payment events with strong idempotency guarantees.
- Own PostgreSQL schemas and query performance for ledger and settlement data.
- Build and maintain event-driven pipelines using Kafka, with careful handling of retries, dead letters and exactly-once semantics.
- Improve observability: tracing, structured logging, SLOs and actionable alerts.
- Mentor two junior engineers and review designs for correctness and operability.
- Partner with compliance to implement audit trails and data-retention requirements.

Requirements
- 4+ years of professional backend experience, with at least 2 in Python.
- Deep working knowledge of PostgreSQL including indexing, transactions and isolation levels.
- Production experience with Kafka or a comparable event streaming platform.
- Strong grasp of distributed systems fundamentals: idempotency, at-least-once delivery, backpressure and failure recovery.
- Experience deploying and debugging services on Kubernetes.
- Clear written communication and the ability to explain trade-offs to non-engineers.

Nice to have
- Experience with financial ledgers, double-entry accounting or reconciliation systems.
- Familiarity with Terraform and infrastructure-as-code.
- Prior on-call ownership of a tier-1 service.
"""
open(os.path.join(out_dir, "sample_jd.txt"), "w").write(jd)
print("wrote jd")
