from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.core.constants import ClaimVerificationState
from app.services.verification_service import verify_generated_claim

LABELLED_CLAIM_CASES = [
    (
        "Worked on a fraud detection model.",
        "Developed a fraud detection model achieving 98% accuracy.",
        ClaimVerificationState.UNSUPPORTED,
    ),
    (
        "Worked on a fraud detection model.",
        "Contributed to the development of a fraud detection model.",
        ClaimVerificationState.VERIFIED,
    ),
    (
        "Built backend APIs in Python and FastAPI.",
        "Built backend APIs in Python, FastAPI, and Kubernetes.",
        ClaimVerificationState.UNSUPPORTED,
    ),
    (
        "Reduced p95 latency by 35% using Redis.",
        "Optimized p95 latency by 35% with Redis caching.",
        ClaimVerificationState.VERIFIED,
    ),
    (
        "Assisted with PostgreSQL migrations.",
        "Architected and directed PostgreSQL migrations.",
        ClaimVerificationState.PARTIALLY_SUPPORTED,
    ),
    (
        "Maintained data pipelines.",
        "Managed a team of 12 engineers building data pipelines.",
        ClaimVerificationState.UNSUPPORTED,
    ),
]


@pytest.mark.parametrize("source,generated,expected", LABELLED_CLAIM_CASES)
def test_claim_verification_benchmark(source: str, generated: str, expected: ClaimVerificationState) -> None:
    res = verify_generated_claim(generated, [source])
    assert res.state == expected


@pytest.mark.asyncio
async def test_checkpoint_resume_does_not_rerun_completed_stages(client: AsyncClient) -> None:
    ws = (await client.post("/api/v1/workspaces")).json()
    hdr = {"Authorization": f"Bearer {ws['workspace_token']}"}

    doc = (
        await client.post(
            "/api/v1/documents",
            files={
                "file": (
                    "r.txt",
                    b"Experience\nBuilt FastAPI and PostgreSQL APIs\nSkills\nPython, FastAPI, PostgreSQL",
                    "text/plain",
                )
            },
            data={"document_type": "resume"},
            headers=hdr,
        )
    ).json()

    proj = (
        await client.post(
            "/api/v1/career-projects",
            json={"name": "Resume Test", "resume_document_id": doc["id"], "jd_raw_text": "Need Python and FastAPI"},
            headers=hdr,
        )
    ).json()

    # First run
    r1 = await client.post(
        f"/api/v1/career-projects/{proj['id']}/career-pack",
        json={"run_sync": True},
        headers=hdr,
    )
    assert r1.status_code == 200
    st1 = (await client.get(f"/api/v1/career-projects/{proj['id']}/career-pack/status", headers=hdr)).json()
    first_jd_runs = [a for a in st1["agent_runs"] if a["stage_name"] == "JD_ANALYSIS"]
    assert len(first_jd_runs) == 1

    # Second run without force_restart -> skips checkpointed JD_ANALYSIS, SKILL_MATCHING, etc.
    r2 = await client.post(
        f"/api/v1/career-projects/{proj['id']}/career-pack",
        json={"run_sync": True, "force_restart": False},
        headers=hdr,
    )
    assert r2.status_code == 200
    st2 = (await client.get(f"/api/v1/career-projects/{proj['id']}/career-pack/status", headers=hdr)).json()
    second_jd_runs = [a for a in st2["agent_runs"] if a["stage_name"] == "JD_ANALYSIS"]
    assert len(second_jd_runs) == 1  # Not re-executed because checkpoint was reused!
