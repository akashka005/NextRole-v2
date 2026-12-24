from __future__ import annotations
import json
from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from app.api.dependencies import get_current_workspace
from app.core.config import get_settings
from app.core.constants import ALLOWED_MIME_TYPES
from app.db.models.career_tools import Application
from app.db.models.workspace import CareerProject, Document, Workspace
from app.db.session import get_db
from app.schemas.api import (
    WorkspaceCreateRequest,
    WorkspaceCreateResponse,
    WorkspaceResponse,
    WorkspaceRetentionUpdate,
)
from app.services.workspace_service import WorkspaceService

router = APIRouter(tags=["workspaces"])


@router.get("/contract")
async def get_backend_contract() -> dict[str, object]:
    settings = get_settings()
    provider_label = (
        "Groq API" if (settings.llm_provider.lower() == "groq" and settings.groq_api_key) else "Local Deterministic Engine"
    )
    return {
        "version": "2.0.0",
        "aiProvider": provider_label,
        "aiModel": settings.groq_model if settings.groq_api_key else "deterministic-v2",
        "maxResumeBytes": settings.max_upload_size_bytes,
        "acceptedMimeTypes": list(ALLOWED_MIME_TYPES.keys()),
        "acceptedExtensions": list(ALLOWED_MIME_TYPES.values()),
        "minJdChars": 40,
        "maxJdChars": 30000,
    }


async def _workspace_with_stats(db: AsyncSession, ws: Workspace) -> WorkspaceResponse:
    proj_count = int(
        (
            await db.execute(
                select(func.count(CareerProject.id)).where(CareerProject.workspace_id == ws.id)
            )
        ).scalar_one()
    )
    app_count = int(
        (
            await db.execute(
                select(func.count(Application.id)).where(Application.workspace_id == ws.id)
            )
        ).scalar_one()
    )
    doc_stats = (
        await db.execute(
            select(
                func.count(Document.id),
                func.coalesce(func.sum(Document.file_size_bytes), 0),
            ).where(Document.workspace_id == ws.id)
        )
    ).one()
    return WorkspaceResponse(
        id=ws.id,
        label=ws.label,
        retention_days=ws.retention_days,
        last_activity_at=ws.last_activity_at,
        created_at=ws.created_at,
        project_count=proj_count,
        application_count=app_count,
        document_count=int(doc_stats[0]),
        storage_bytes=int(doc_stats[1]),
    )


@router.post("/workspaces", response_model=WorkspaceCreateResponse, status_code=status.HTTP_201_CREATED)
async def create_workspace(
    body: WorkspaceCreateRequest | None = None,
    db: AsyncSession = Depends(get_db),
) -> WorkspaceCreateResponse:
    req = body or WorkspaceCreateRequest()
    ws, raw_token = await WorkspaceService(db).create_workspace(
        label=req.label,
        retention_days=req.retention_days,
    )
    return WorkspaceCreateResponse(
        id=ws.id,
        label=ws.label,
        retention_days=ws.retention_days,
        last_activity_at=ws.last_activity_at,
        created_at=ws.created_at,
        workspace_token=raw_token,
    )


@router.get("/workspaces/me", response_model=WorkspaceResponse)
async def get_my_workspace(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceResponse:
    return await _workspace_with_stats(db, workspace)


@router.patch("/workspaces/me/retention", response_model=WorkspaceResponse)
async def update_workspace_retention(
    body: WorkspaceRetentionUpdate,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceResponse:
    updated = await WorkspaceService(db).update_retention(workspace, body.retention_days)
    return await _workspace_with_stats(db, updated)


@router.get("/workspaces/me/export")
async def export_my_workspace(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Response:
    projects = (
        await db.execute(
            select(CareerProject).where(CareerProject.workspace_id == workspace.id)
        )
    ).scalars().all()
    applications = (
        await db.execute(
            select(Application).where(Application.workspace_id == workspace.id)
        )
    ).scalars().all()
    payload = {
        "workspace": {
            "id": str(workspace.id),
            "label": workspace.label,
            "retention_days": workspace.retention_days,
            "created_at": workspace.created_at.isoformat(),
        },
        "projects": [
            {
                "id": str(p.id),
                "name": p.name,
                "workflow_status": p.workflow_status,
                "created_at": p.created_at.isoformat(),
            }
            for p in projects
        ],
        "applications": [
            {
                "id": str(a.id),
                "company": a.company,
                "role": a.role,
                "status": a.status,
                "notes": a.notes,
            }
            for a in applications
        ],
    }
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="nextrole-workspace.json"'},
    )


@router.delete("/workspaces/me", status_code=status.HTTP_200_OK)
async def delete_my_workspace(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    summary = await WorkspaceService(db).delete_workspace(workspace.id)
    return {"deleted": True, "workspace_id": str(workspace.id), **summary}