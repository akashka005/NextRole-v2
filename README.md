<div align="center">

# NextRole v2

### Evidence-Grounded AI Career Intelligence Platform

*A privacy-first, zero-login, multi-agent platform that transforms resumes and job descriptions into explainable career decisions, truthful application materials, and adaptive interview preparation.*

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![PostgreSQL + pgvector](https://img.shields.io/badge/PostgreSQL_16-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://github.com/pgvector/pgvector)
[![Redis + arq](https://img.shields.io/badge/Redis-arq_Worker-DC382D?style=flat-square&logo=redis&logoColor=white)](https://arq-docs.helpmanual.io)
[![Groq API](https://img.shields.io/badge/Groq-GPT_OSS_120B_%2F_20B-F55036?style=flat-square)](https://groq.com)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)

</div>

---

## Core Principle: Evidence Before Generation

Existing AI resume tools frequently produce generic rewrites, opaque match scores, or fabricated metrics and skills. **NextRole v2** is architected around two first-class domain primitives:

1. **The Evidence Graph** — Every resume is parsed into atomic `Evidence` records (skills, roles, projects, responsibilities, achievements, metrics, qualifications) retaining exact page numbers, section headings, and character offsets, indexed with local vector embeddings in PostgreSQL (`pgvector`).
2. **The Resume Truthfulness Ledger** — Every generated resume bullet is explicitly linked via `ClaimEvidence` back to its source evidence and audited deterministically for invented numbers/metrics, unbacked tools, and ownership inflation before export.

> **Example:** If your resume says *"Worked on a fraud detection model"* and a model proposes *"Developed a fraud detection model achieving 98% accuracy"*, NextRole's deterministic verifier automatically flags `invented_metric: ['98%']` as **`unsupported`** and blocks silent export until reviewed, edited, or rejected.

---

## System Architecture

```mermaid
flowchart TB
    UI["React 19 + TypeScript + Rare UI Frontend\n(Dark/Light Parity · HookSidebar · GooeyNav · FluidOrb)"]
    API["FastAPI Backend (/api/v1)\nZero-Login Bearer Auth · Rate Limiting · SSE Streaming"]
    WORKER["arq Async Worker\nCheckpointed 8-Agent State Machine · Nightly Retention Cron"]

    subgraph AGENTS["Multi-Agent Pipeline"]
        direction LR
        A1["Ingestion & PII Redaction"] --> A2["Evidence Extraction\n+ Local Embeddings"]
        A2 --> A3["JD Agent\n(Groq GPT-OSS)"]
        A3 --> A4["Skill Gap Agent\n(Hybrid Vector + Deterministic)"]
        A4 --> A5["Resume · Interview · Cover Letter\n+ Battlecard Agents"]
        A5 --> A6["Quality Agent\n(Deterministic Verifier + Bounded Retry)"]
    end

    PG[("PostgreSQL 16\n+ pgvector")]
    REDIS[("Redis 7\narq Queue")]
    STORE[("Local Volume Storage\nOpaque UUID Keys")]
    GROQ["Groq API\nopenai/gpt-oss-120b + 20b"]

    UI <-->|"HTTP / SSE (Last-Event-ID)"| API
    API <--> PG
    API --> REDIS
    API <--> STORE
    REDIS --> WORKER
    WORKER --> AGENTS
    AGENTS <--> GROQ
    WORKER <--> PG
    WORKER <--> STORE
```

---

## Key Capabilities

### Core Career Intelligence
- **Document Ingestion & ATS Parse Check:** Validates magic-byte file signatures (PDF, DOCX, TXT), rejects spoofed/encrypted binaries, detects scanned PDFs requiring OCR, preserves page/character offsets, and produces an actionable ATS parseability report.
- **Privacy Preprocessing:** Redacts direct contact PII (emails, phone numbers, street addresses, profile URLs) before external LLM calls and delimits untrusted document text (`<UNTRUSTED_...>`) with prompt-injection detection.
- **Explainable Deterministic Match Scoring:** Computes weighted alignment across **Skills (40%)**, **Experience (30%)**, **Projects (20%)**, and **Keywords (10%)** using deterministic application logic — never LLM-invented scores — distinguishing `direct`, `equivalent`, `partial`, `missing`, and `uncertain` matches.
- **Resume Studio & Evidence Diff:** Side-by-side comparison of original bullets, tailored proposals, and anchored source excerpts with full `accept` / `edit` / `reject` audit history (`ReviewDecision`). User edits are transparently tracked as `user_edited` rather than silently marked `verified`.
- **Approved-Only Exports:** Generates clean **DOCX** (`python-docx`) and **PDF** (`ReportLab`) documents strictly excluding rejected and unreviewed unsupported claims.

### Full Career Lifecycle
- **Interview Preparation & Battlecard:** Role-specific technical, behavioral, and project deep-dive questions separating grounded candidate facts from general guidance, plus a print-ready interview-day battlecard with STAR prompts and interactive checklist.
- **Interactive Mock Interviews:** One-question-at-a-time coaching sessions evaluating technical correctness, relevance, depth, clarity, and evidence usage with follow-up questions and session performance summaries.
- **Adaptive Skill Roadmaps:** Converts missing and partial skill gaps into prioritized learning plans adjusted to target interview dates and weekly study hours.
- **Application Tracker & Multi-JD Comparisons:** Track applications (`saved` → `applied` → `interview` → `offer` / `rejected`) with status history, and compare multiple target JDs against one resume using consistent evidence-backed scoring.
- **Agent Observatory:** Real-time SSE progress streaming (`Last-Event-ID` replay), per-stage checkpoints (survives worker restarts without re-running completed stages), token/latency telemetry, and bounded retries with automatic Groq `429` fallback (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`).

### Zero-Login Privacy & Security
- **High-Entropy Bearer Credentials:** Workspaces are created without accounts using `nrw_...` tokens stored server-side only as salted HMAC-SHA256 hashes (verified in constant time).
- **Strict Workspace Isolation:** Every document, project, claim, interview, roadmap, application, and export is strictly authorized against the authenticated workspace.
- **One-Click Erasure & Retention:** Delete a workspace in one action (cascading DB records + stored uploads + exports) or configure automatic inactivity retention purged nightly by the worker cron.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Motion (Framer Motion), TanStack Query, Zustand, Recharts, Lucide Icons, [Rare UI](https://www.rareui.com) components |
| **Backend API** | FastAPI, Pydantic v2, Uvicorn, Structlog |
| **Orchestration & Jobs** | Deterministic Python Async State Machine, Redis 7, `arq` Worker, Server-Sent Events (SSE) |
| **Database & Search** | PostgreSQL 16, `pgvector`, SQLAlchemy 2.0 (async + `asyncpg`), Alembic |
| **LLM & Embeddings** | Groq API (`openai/gpt-oss-120b` + `openai/gpt-oss-20b` fallback; offline deterministic mock provider when no key is set), Local Sentence Transformers (with deterministic hash-projection fallback) |
| **Documents & Exports** | `pypdf`, `python-docx`, `ReportLab` |
| **DevOps & Quality** | Docker Compose, GitHub Actions CI, Pytest, Ruff, Mypy, Trivy |

---

## Quick Start

### 1. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your Groq API key (optional — if omitted, the backend runs cleanly using its built-in deterministic offline engine):

```env
GROQ_API_KEY=gsk_your_key_here
GROQ_MODEL=openai/gpt-oss-120b
GROQ_FAST_MODEL=openai/gpt-oss-20b
```

### 2. Run the Full Stack with Docker Compose

```bash
docker compose up --build
```

Services started:
- **Frontend UI:** http://localhost:3000 (Nginx serving the production build and proxying `/api/*` to the backend)
- **Backend API:** http://localhost:8000 (Swagger OpenAPI docs at http://localhost:8000/docs, health at `/health` & `/health/ready`)
- **PostgreSQL 16 + pgvector:** `localhost:5432`
- **Redis 7 + arq Worker:** `localhost:6379`

### 3. Local Development (Hot Reload)

Run infrastructure + backend in Docker and Vite locally for instant HMR:

```bash
# Start Postgres, Redis, API, and Worker
docker compose up --build -d postgres redis api worker

# Run Frontend dev server (proxies /api -> http://127.0.0.1:8000)
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173/**.

---

## API Overview (`/api/v1`)

| Domain | Endpoints |
|---|---|
| **Contract & Health** | `GET /health` · `GET /health/ready` · `GET /api/v1/contract` |
| **Workspaces** | `POST /api/v1/workspaces` · `GET /workspaces/me` · `PATCH /workspaces/me/retention` · `GET /workspaces/me/export` · `DELETE /workspaces/me` |
| **Documents** | `POST /api/v1/documents` · `GET /documents` · `GET /documents/{id}` · `GET /documents/{id}/status` · `DELETE /documents/{id}` |
| **Career Projects** | `POST /api/v1/career-projects` · `GET /career-projects` · `GET /career-projects/{id}` · `PATCH /career-projects/{id}` · `DELETE /career-projects/{id}` |
| **Career Pack & SSE** | `POST /career-projects/{id}/career-pack` · `GET /career-projects/{id}/career-pack` · `GET /career-projects/{id}/career-pack/status` · `GET /career-projects/{id}/events` |
| **Evidence & Reviews** | `GET /career-projects/{id}/evidence` · `GET /career-projects/{id}/claims` · `POST /career-projects/{id}/reviews` · `PATCH /career-projects/{id}/claims/{cid}` |
| **Mock Interviews** | `POST /career-projects/{id}/interviews` · `GET /career-projects/{id}/interviews` · `GET /interviews/{sid}` · `POST /interviews/{sid}/responses` · `POST /interviews/{sid}/complete` |
| **Roadmaps** | `POST /career-projects/{id}/roadmaps` · `GET /career-projects/{id}/roadmaps` · `PATCH /roadmaps/{rid}/tasks/{tid}` |
| **Tracker & Compare** | `POST/GET/PATCH/DELETE /api/v1/applications` · `POST/GET /api/v1/comparisons` |
| **Exports** | `POST /career-projects/{id}/exports` · `GET /exports/{eid}` · `GET /exports/{eid}/download` |

---

## Testing, Linting & Evaluation

### Backend
```bash
cd backend
pip install -e ".[dev]"

# Lint & static type check
ruff check app tests scripts
mypy app

# Run full test suite (unit, integration, security isolation, and evaluation)
pytest -v

# Run standalone truthfulness verification benchmark
python scripts/evaluate_claims.py
```

### Frontend
```bash
cd frontend
npm run lint    # tsc --noEmit
npm run build   # Vite production bundle
```

---

## Database Migrations & Backup / Restore

```bash
# Run Alembic migrations manually
cd backend
alembic upgrade head

# Backup PostgreSQL database
docker compose exec postgres pg_dump -U nextrole nextrole > nextrole_backup.sql

# Restore PostgreSQL database
cat nextrole_backup.sql | docker compose exec -T postgres psql -U nextrole nextrole
```

---

## Repository Structure

```text
NextRole-v2/
├── docker-compose.yml          # Full-stack local orchestration (postgres, redis, api, worker, frontend)
├── .env.example                # Environment variable template
├── .github/workflows/ci.yml    # CI pipeline (Ruff, Mypy, Pytest, Docker build, Trivy scan)
├── v2.md                       # Complete product & backend architecture specification
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── migrations/             # Alembic async migrations (pgvector + schema)
│   ├── app/
│   │   ├── main.py             # FastAPI app, security headers, CORS, health checks
│   │   ├── api/v1/             # Versioned REST & SSE endpoints
│   │   ├── agents/             # 8 specialized Pydantic-validated agents
│   │   ├── orchestration/      # Checkpointed async workflow state machine & event bus
│   │   ├── llm/                # Groq provider (with 429 fallback), mock provider, versioned prompts
│   │   ├── embeddings/         # Local Sentence Transformers + hash-projection fallback
│   │   ├── services/           # Parsing, ATS check, PII redaction, matching, scoring, verification, exports
│   │   ├── db/                 # SQLAlchemy 2.0 async models & pgvector types
│   │   ├── storage/            # Workspace-scoped opaque-key local storage
│   │   └── workers/            # Redis + arq worker & retention cron
│   ├── scripts/                # init_db.py & evaluate_claims.py
│   └── tests/                  # Unit, integration, security, and evaluation test suites
└── frontend/
    ├── Dockerfile & nginx.conf
    ├── package.json & vite.config.ts
    └── src/
        ├── api/client.ts       # Full FastAPI /api/v1 adapter & SSE stream client
        ├── components/rareui/  # 10 Rare UI components (FluidOrb, HookSidebar, GooeyNav, StepPlayer, etc.)
        ├── components/layout/  # AppShell, CommandPalette
        ├── components/ui/      # Core Primitives & motion helpers
        ├── features/           # 16 domain pages (Landing, Workspace, Resume Studio, Evidence Graph, etc.)
        └── lib/sound.ts        # Synthesized Web Audio tactile feedback engine
```

---

## Credits & Attribution

- UI design system and flagship interactive components inspired by and adapted from **[Rare UI](https://www.rareui.com)**.
- Tactile micro-interaction and Web Audio feedback patterns inspired by **[Bencho](https://www.bencho.dev)**.
