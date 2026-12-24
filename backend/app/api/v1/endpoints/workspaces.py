from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.schemas.api import (
    WorkspaceCreateRequest,
    WorkspaceCreateResponse,
    WorkspaceResponse,
    WorkspaceRetentionUpdate,
)
from app.services.workspace_service import WorkspaceService

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


@router.post("", response_model=WorkspaceCreateResponse, status_code=status.HTTP_201_CREATED)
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


@router.get("/me", response_model=WorkspaceResponse)
async def get_my_workspace(
    workspace: Workspace = Depends(get_current_workspace),
) -> WorkspaceResponse:
    return WorkspaceResponse.model_validate(workspace)


@router.patch("/me/retention", response_model=WorkspaceResponse)
async def update_workspace_retention(
    body: WorkspaceRetentionUpdate,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> WorkspaceResponse:
    updated = await WorkspaceService(db).update_retention(workspace, body.retention_days)
    return WorkspaceResponse.model_validate(updated)


@router.delete("/me", status_code=status.HTTP_200_OK)
async def delete_my_workspace(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    summary = await WorkspaceService(db).delete_workspace(workspace.id)
    return {"deleted": True, "workspace_id": str(workspace.id), **summary}
