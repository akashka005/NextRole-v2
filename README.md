# NextRole v2

> **NextRole — An Evidence-Grounded AI Career Intelligence Platform.**
>
> A privacy-first, zero-login, multi-agent system that transforms resumes and job descriptions into explainable career decisions, truthful application materials, and adaptive interview preparation.

## Architecture Highlights

- **Evidence Graph & Resume Truthfulness Ledger:** Every generated resume claim is linked to atomic source `Evidence` records (with page numbers and character offsets) and deterministically audited for invented metrics, tools, or ownership inflation.
- **Zero-Login Workspace Model:** High-entropy bearer credentials (`nrw_...`) hashed with HMAC-SHA256; strict workspace isolation on every endpoint; one-action complete deletion of DB records and local storage files; configurable inactivity retention.
- **Deterministic Explainable Matching:** Hybrid local Sentence Transformers embeddings + normalized skill taxonomy + configurable weighted scoring (40% skills, 30% experience, 20% projects, 10% keywords).
- **Resumable Async Orchestrator:** 8-agent deterministic Python async state machine with stage checkpointing, parallel generation (Resume, Interview Prep, Cover Letter), bounded retries, `AgentRun` tracing, and SSE progress streaming with `Last-Event-ID` replay.
- **Full Career Lifecycle API (`/api/v1`):** Workspaces, Documents + ATS Parse Check, Career Projects, Career Packs + SSE Events, Evidence & Claim Reviews, Interactive Mock Interviews, Adaptive Skill Roadmaps, Application Tracker, Multi-JD Comparisons, and DOCX/PDF Exports.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# Optionally set GROQ_API_KEY in .env (falls back to deterministic local mock provider if unset)
docker compose up --build
```

The API will be available at `http://localhost:8000` with interactive OpenAPI docs at `http://localhost:8000/docs`.

## Local Development & Testing

```bash
cd backend
pip install -e ".[dev]"
pytest -v
```

### Database Migrations

```bash
cd backend
alembic upgrade head
```

### Backup & Restore (PostgreSQL)

```bash
# Backup
docker compose exec postgres pg_dump -U nextrole nextrole > nextrole_backup.sql

# Restore
cat nextrole_backup.sql | docker compose exec -T postgres psql -U nextrole nextrole
```
