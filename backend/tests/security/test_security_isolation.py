from __future__ import annotations

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_workspace_isolation_and_auth_enforcement(client: AsyncClient) -> None:
    # Missing token -> 401
    resp = await client.get("/api/v1/workspaces/me")
    assert resp.status_code == 401

    # Invalid token -> 401
    resp = await client.get("/api/v1/workspaces/me", headers={"Authorization": "Bearer nrw_invalid"})
    assert resp.status_code == 401

    # Create Workspace A and Workspace B
    ws_a = (await client.post("/api/v1/workspaces")).json()
    ws_b = (await client.post("/api/v1/workspaces")).json()
    hdr_a = {"Authorization": f"Bearer {ws_a['workspace_token']}"}
    hdr_b = {"Authorization": f"Bearer {ws_b['workspace_token']}"}

    # Upload document in Workspace A
    doc_a = (
        await client.post(
            "/api/v1/documents",
            files={"file": ("resume.txt", b"Experience\nBuilt Python APIs", "text/plain")},
            data={"document_type": "resume"},
            headers=hdr_a,
        )
    ).json()

    # Workspace B cannot read or delete Workspace A's document
    assert (await client.get(f"/api/v1/documents/{doc_a['id']}", headers=hdr_b)).status_code == 404
    assert (await client.delete(f"/api/v1/documents/{doc_a['id']}", headers=hdr_b)).status_code == 404

    # Workspace B cannot attach Workspace A's document to a project
    cross_proj = await client.post(
        "/api/v1/career-projects",
        json={"name": "Hijack", "resume_document_id": doc_a["id"], "jd_raw_text": "Python"},
        headers=hdr_b,
    )
    assert cross_proj.status_code == 404


@pytest.mark.asyncio
async def test_upload_security_spoofing_and_headers(client: AsyncClient) -> None:
    ws = (await client.post("/api/v1/workspaces")).json()
    hdr = {"Authorization": f"Bearer {ws['workspace_token']}"}

    # Spoofed PDF extension with plain text bytes -> rejected
    bad_pdf = await client.post(
        "/api/v1/documents",
        files={"file": ("evil.pdf", b"not actually a pdf", "application/pdf")},
        data={"document_type": "resume"},
        headers=hdr,
    )
    assert bad_pdf.status_code == 400

    # Binary payload disguised as .txt -> rejected
    bad_bin = await client.post(
        "/api/v1/documents",
        files={"file": ("shell.txt", b"\x00\x01\x02ELF\x00binary", "text/plain")},
        data={"document_type": "resume"},
        headers=hdr,
    )
    assert bad_bin.status_code == 400

    # Security headers present on responses
    health = await client.get("/health")
    assert health.headers["x-content-type-options"] == "nosniff"
    assert health.headers["x-frame-options"] == "DENY"
