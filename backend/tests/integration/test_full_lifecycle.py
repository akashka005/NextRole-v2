from __future__ import annotations

import pytest
from httpx import AsyncClient

SAMPLE_RESUME = b"""Jordan Lee
jordan.lee@example.com | (415) 555-0192

Summary
Backend software engineer building reliable Python APIs and distributed systems.

Experience
Backend Engineer, Acme Corp (Jan 2022 - Present)
- Built REST APIs with Python, FastAPI, PostgreSQL, and Redis.
- Worked on a fraud detection model for transaction screening.
- Automated CI/CD pipelines using Docker and Pytest.

Projects
NextRole Engine
- Implemented vector retrieval with PostgreSQL and pgvector.

Skills
Python, FastAPI, PostgreSQL, Redis, Docker, Pytest, SQL

Education
B.S. Computer Science (2018 - 2022)
"""

SAMPLE_JD_1 = """Senior Backend Engineer (Python / FastAPI)
We are looking for a backend engineer with strong experience in Python, FastAPI, PostgreSQL, Redis, Docker, and Kubernetes.
Responsibilities:
- Design scalable REST APIs and async background workers.
- Maintain PostgreSQL schemas and vector indexes.
Preferred: GraphQL, AWS.
"""

SAMPLE_JD_2 = """Frontend React Engineer
Seeking a frontend specialist with deep expertise in React, TypeScript, CSS, and GraphQL.
"""


@pytest.mark.asyncio
async def test_complete_nextrole_backend_lifecycle(client: AsyncClient) -> None:
    # 1. Health check
    h = await client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    # 2. Zero-login workspace creation
    ws_resp = await client.post("/api/v1/workspaces", json={"label": "E2E Test", "retention_days": 30})
    assert ws_resp.status_code == 201
    ws_data = ws_resp.json()
    token = ws_data["workspace_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = await client.get("/api/v1/workspaces/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["retention_days"] == 30

    # Update retention
    ret = await client.patch("/api/v1/workspaces/me/retention", json={"retention_days": 60}, headers=headers)
    assert ret.status_code == 200
    assert ret.json()["retention_days"] == 60

    # 3. Upload resume document
    doc_resp = await client.post(
        "/api/v1/documents",
        files={"file": ("resume.txt", SAMPLE_RESUME, "text/plain")},
        data={"document_type": "resume"},
        headers=headers,
    )
    assert doc_resp.status_code == 201
    doc = doc_resp.json()
    assert doc["parsing_status"] == "completed"
    assert doc["ats_report"]["parseability_score"] >= 70
    doc_id = doc["id"]

    # 4. Create Career Project
    proj_resp = await client.post(
        "/api/v1/career-projects",
        json={
            "name": "Acme Senior Backend Role",
            "resume_document_id": doc_id,
            "jd_raw_text": SAMPLE_JD_1,
        },
        headers=headers,
    )
    assert proj_resp.status_code == 201
    project_id = proj_resp.json()["id"]

    # 5. Execute Career Pack workflow
    start_resp = await client.post(
        f"/api/v1/career-projects/{project_id}/career-pack",
        json={"run_sync": True},
        headers=headers,
    )
    assert start_resp.status_code == 200
    assert start_resp.json()["workflow_status"] == "COMPLETED"

    # 6. Check status, checkpoints, agent runs, and outputs
    status_resp = await client.get(f"/api/v1/career-projects/{project_id}/career-pack/status", headers=headers)
    assert status_resp.status_code == 200
    st = status_resp.json()
    assert "EVIDENCE_EXTRACTION" in st["completed_stages"]
    assert "QUALITY_CHECK" in st["completed_stages"]
    assert len(st["agent_runs"]) >= 6

    pack_resp = await client.get(f"/api/v1/career-projects/{project_id}/career-pack", headers=headers)
    assert pack_resp.status_code == 200
    outputs = pack_resp.json()["outputs"]
    for key in (
        "jd_analysis",
        "skill_gap",
        "match_score",
        "tailored_resume",
        "interview_prep",
        "cover_letter",
        "battlecard",
        "quality_report",
    ):
        assert key in outputs

    # 7. SSE events endpoint
    sse_resp = await client.get(f"/api/v1/career-projects/{project_id}/events", headers=headers)
    assert sse_resp.status_code == 200
    assert "workflow.completed" in sse_resp.text

    # 8. Evidence & Claims & Review decisions
    ev_resp = await client.get(f"/api/v1/career-projects/{project_id}/evidence", headers=headers)
    assert ev_resp.status_code == 200
    assert len(ev_resp.json()) >= 5

    claims_resp = await client.get(f"/api/v1/career-projects/{project_id}/claims", headers=headers)
    assert claims_resp.status_code == 200
    claims = claims_resp.json()
    assert len(claims) >= 2
    assert len(claims[0]["source_evidence_ids"]) >= 1

    # Accept first claim, edit second claim, reject third if present
    c0_id = claims[0]["id"]
    c1_id = claims[1]["id"]
    acc = await client.patch(
        f"/api/v1/career-projects/{project_id}/claims/{c0_id}",
        json={"action": "accept"},
        headers=headers,
    )
    assert acc.status_code == 200
    assert acc.json()["verification_state"] == "accepted"

    ed = await client.patch(
        f"/api/v1/career-projects/{project_id}/claims/{c1_id}",
        json={"action": "edit", "user_edited_text": "User-confirmed truthful bullet."},
        headers=headers,
    )
    assert ed.status_code == 200
    assert ed.json()["verification_state"] == "user_edited"

    if len(claims) >= 3:
        c2_id = claims[2]["id"]
        rej = await client.post(
            f"/api/v1/career-projects/{project_id}/reviews",
            json={"claim_id": c2_id, "action": "reject", "notes": "Not needed"},
            headers=headers,
        )
        assert rej.status_code == 201

    # 9. Export DOCX and PDF (rejected claims must be excluded)
    exp_docx = await client.post(
        f"/api/v1/career-projects/{project_id}/exports",
        json={"export_format": "docx"},
        headers=headers,
    )
    assert exp_docx.status_code == 201
    docx_meta = exp_docx.json()
    if len(claims) >= 3:
        assert claims[2]["id"] not in docx_meta["included_claim_ids"]

    dl_docx = await client.get(f"/api/v1/exports/{docx_meta['id']}/download", headers=headers)
    assert dl_docx.status_code == 200
    assert dl_docx.content[:2] == b"PK"

    exp_pdf = await client.post(
        f"/api/v1/career-projects/{project_id}/exports",
        json={"export_format": "pdf"},
        headers=headers,
    )
    assert exp_pdf.status_code == 201
    dl_pdf = await client.get(f"/api/v1/exports/{exp_pdf.json()['id']}/download", headers=headers)
    assert dl_pdf.status_code == 200
    assert dl_pdf.content[:5] == b"%PDF-"

    # 10. Interactive Mock Interview
    iv_start = await client.post(
        f"/api/v1/career-projects/{project_id}/interviews",
        json={"focus": "technical", "max_questions": 3},
        headers=headers,
    )
    assert iv_start.status_code == 201
    session_id = iv_start.json()["id"]

    iv_ans = await client.post(
        f"/api/v1/interviews/{session_id}/responses",
        json={
            "user_response": "I built FastAPI services with PostgreSQL and Redis caching, adding pytest suites for reliability."
        },
        headers=headers,
    )
    assert iv_ans.status_code == 201
    assert "feedback" in iv_ans.json()

    iv_done = await client.post(f"/api/v1/interviews/{session_id}/complete", headers=headers)
    assert iv_done.status_code == 200
    assert iv_done.json()["status"] == "completed"
    assert iv_done.json()["performance_summary"]["questions_answered"] == 1

    # 11. Adaptive Skill Roadmap
    rm_resp = await client.post(
        f"/api/v1/career-projects/{project_id}/roadmaps",
        json={"available_hours_per_week": 10},
        headers=headers,
    )
    assert rm_resp.status_code == 201
    rm = rm_resp.json()
    if rm["tasks"]:
        tid = rm["tasks"][0]["id"]
        upd = await client.patch(
            f"/api/v1/roadmaps/{rm['id']}/tasks/{tid}",
            json={"status": "in_progress"},
            headers=headers,
        )
        assert upd.status_code == 200
        assert upd.json()["status"] == "in_progress"

    # 12. Application Tracker
    app_resp = await client.post(
        "/api/v1/applications",
        json={"career_project_id": project_id, "company": "Acme Corp", "role": "Senior Backend Engineer"},
        headers=headers,
    )
    assert app_resp.status_code == 201
    app_id = app_resp.json()["id"]

    app_upd = await client.patch(
        f"/api/v1/applications/{app_id}",
        json={"status": "applied", "notes": "Submitted tailored resume"},
        headers=headers,
    )
    assert app_upd.status_code == 200
    assert len(app_upd.json()["status_history"]) == 2

    # 13. Multi-JD Comparison
    proj2_resp = await client.post(
        "/api/v1/career-projects",
        json={"name": "Frontend React Role", "resume_document_id": doc_id, "jd_raw_text": SAMPLE_JD_2},
        headers=headers,
    )
    proj2_id = proj2_resp.json()["id"]
    await client.post(
        f"/api/v1/career-projects/{proj2_id}/career-pack",
        json={"run_sync": True},
        headers=headers,
    )
    comp_resp = await client.post(
        "/api/v1/comparisons",
        json={"career_project_ids": [project_id, proj2_id]},
        headers=headers,
    )
    assert comp_resp.status_code == 201
    rankings = comp_resp.json()["ranking_results"]
    assert rankings[0]["career_project_id"] == project_id  # Backend role should outrank Frontend role

    # 14. Workspace deletion removes DB records and stored files
    del_resp = await client.delete("/api/v1/workspaces/me", headers=headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True
    assert del_resp.json()["files_deleted"] >= 3  # resume + docx export + pdf export

    # Credential is now invalid
    after = await client.get("/api/v1/workspaces/me", headers=headers)
    assert after.status_code == 401
