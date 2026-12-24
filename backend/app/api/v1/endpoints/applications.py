from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.core.constants import ApplicationStatus
from app.core.exceptions import NotFoundError
from app.db.base import utcnow
from app.db.models.career_tools import Application
from app.db.models.workspace import CareerProject, Workspace
from app.db.session import get_db
from app.schemas.api import ApplicationCreate, ApplicationResponse, ApplicationUpdate

router = APIRouter(prefix="/applications", tags=["applications"])


@router.post("", response_model=ApplicationResponse, status_code=status.HTTP_201_CREATED)
async def create_application(
    body: ApplicationCreate,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    if body.career_project_id is not None:
        proj = (
            await db.execute(
                select(CareerProject).where(
                    CareerProject.id == body.career_project_id,
                    CareerProject.workspace_id == workspace.id,
                )
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Linked career project not found in this workspace.")

    now = utcnow()
    app_row = Application(
        workspace_id=workspace.id,
        career_project_id=body.career_project_id,
        company=body.company,
        role=body.role,
        job_url=body.job_url,
        status=body.status.value,
        status_history=[{"status": body.status.value, "changed_at": now.isoformat()}],
        notes=body.notes,
        applied_at=now if body.status == ApplicationStatus.APPLIED else None,
    )
    db.add(app_row)
    await db.commit()
    await db.refresh(app_row)
    return ApplicationResponse.model_validate(app_row)


@router.get("", response_model=list[ApplicationResponse])
async def list_applications(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[ApplicationResponse]:
    rows = (
        (
            await db.execute(
                select(Application)
                .where(Application.workspace_id == workspace.id)
                .order_by(Application.updated_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [ApplicationResponse.model_validate(a) for a in rows]


@router.get("/{application_id}", response_model=ApplicationResponse)
async def get_application(
    application_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    row = (
        await db.execute(
            select(Application).where(
                Application.id == application_id,
                Application.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Application not found.")
    return ApplicationResponse.model_validate(row)


@router.patch("/{application_id}", response_model=ApplicationResponse)
async def update_application(
    application_id: uuid.UUID,
    body: ApplicationUpdate,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    row = (
        await db.execute(
            select(Application).where(
                Application.id == application_id,
                Application.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Application not found.")

    if body.company is not None:
        row.company = body.company
    if body.role is not None:
        row.role = body.role
    if body.job_url is not None:
        row.job_url = body.job_url
    if body.notes is not None:
        row.notes = body.notes
    if body.status is not None and body.status.value != row.status:
        now = utcnow()
        row.status = body.status.value
        row.status_history = [
            *(row.status_history or []),
            {"status": body.status.value, "changed_at": now.isoformat()},
        ]
        if body.status == ApplicationStatus.APPLIED and row.applied_at is None:
            row.applied_at = now

    await db.commit()
    await db.refresh(row)
    return ApplicationResponse.model_validate(row)


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_application(
    application_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> None:
    row = (
        await db.execute(
            select(Application).where(
                Application.id == application_id,
                Application.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Application not found.")
    await db.delete(row)
    await db.commit()
