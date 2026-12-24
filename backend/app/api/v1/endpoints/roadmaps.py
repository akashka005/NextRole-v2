from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.schemas.api import (
    RoadmapCreateRequest,
    RoadmapResponse,
    RoadmapTaskPatchRequest,
    RoadmapTaskResponse,
)
from app.services.roadmap_service import RoadmapService

router = APIRouter(tags=["roadmaps"])


@router.post(
    "/career-projects/{project_id}/roadmaps",
    response_model=RoadmapResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_roadmap(
    project_id: uuid.UUID,
    body: RoadmapCreateRequest | None = None,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> RoadmapResponse:
    req = body or RoadmapCreateRequest()
    rm, tasks = await RoadmapService(db).generate_roadmap(
        workspace_id=workspace.id,
        project_id=project_id,
        target_date=req.target_date,
        available_hours_per_week=req.available_hours_per_week,
    )
    return RoadmapResponse(
        id=rm.id,
        career_project_id=rm.career_project_id,
        target_date=rm.target_date,
        available_hours_per_week=rm.available_hours_per_week,
        status=rm.status,
        summary=rm.summary,
        tasks=[RoadmapTaskResponse.model_validate(t) for t in tasks],
        created_at=rm.created_at,
    )


@router.get("/career-projects/{project_id}/roadmaps", response_model=list[RoadmapResponse])
async def list_roadmaps(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[RoadmapResponse]:
    items = await RoadmapService(db).list_roadmaps(workspace.id, project_id)
    return [
        RoadmapResponse(
            id=rm.id,
            career_project_id=rm.career_project_id,
            target_date=rm.target_date,
            available_hours_per_week=rm.available_hours_per_week,
            status=rm.status,
            summary=rm.summary,
            tasks=[RoadmapTaskResponse.model_validate(t) for t in tasks],
            created_at=rm.created_at,
        )
        for rm, tasks in items
    ]


@router.patch("/roadmaps/{roadmap_id}/tasks/{task_id}", response_model=RoadmapTaskResponse)
async def update_roadmap_task(
    roadmap_id: uuid.UUID,
    task_id: uuid.UUID,
    body: RoadmapTaskPatchRequest,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> RoadmapTaskResponse:
    task = await RoadmapService(db).update_task_status(
        workspace_id=workspace.id,
        roadmap_id=roadmap_id,
        task_id=task_id,
        status=body.status,
    )
    return RoadmapTaskResponse.model_validate(task)
