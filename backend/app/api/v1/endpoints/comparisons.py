from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.schemas.api import ComparisonCreateRequest, ComparisonResponse
from app.services.comparison_service import ComparisonService

router = APIRouter(prefix="/comparisons", tags=["comparisons"])


@router.post("", response_model=ComparisonResponse, status_code=status.HTTP_201_CREATED)
async def create_comparison(
    body: ComparisonCreateRequest,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ComparisonResponse:
    comp = await ComparisonService(db).create_comparison(
        workspace_id=workspace.id,
        career_project_ids=body.career_project_ids,
    )
    return ComparisonResponse.model_validate(comp)


@router.get("/{comparison_id}", response_model=ComparisonResponse)
async def get_comparison(
    comparison_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ComparisonResponse:
    comp = await ComparisonService(db).get_comparison(workspace.id, comparison_id)
    return ComparisonResponse.model_validate(comp)
