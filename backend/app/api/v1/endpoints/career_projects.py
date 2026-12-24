from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.core.exceptions import NotFoundError
from app.db.models.workspace import CareerProject, Document, Workspace
from app.db.session import get_db
from app.schemas.api import (
    CareerProjectCreate,
    CareerProjectResponse,
    CareerProjectUpdate,
)

router = APIRouter(prefix="/career-projects", tags=["career-projects"])


async def _verify_doc_in_workspace(db: AsyncSession, workspace_id: uuid.UUID, doc_id: uuid.UUID | None) -> None:
    if doc_id is None:
        return
    doc = (
        await db.execute(select(Document).where(Document.id == doc_id, Document.workspace_id == workspace_id))
    ).scalar_one_or_none()
    if doc is None:
        raise NotFoundError(f"Document {doc_id} not found in this workspace.")


@router.post("", response_model=CareerProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_career_project(
    body: CareerProjectCreate,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CareerProjectResponse:
    await _verify_doc_in_workspace(db, workspace.id, body.resume_document_id)
    await _verify_doc_in_workspace(db, workspace.id, body.jd_document_id)

    project = CareerProject(
        workspace_id=workspace.id,
        name=body.name,
        resume_document_id=body.resume_document_id,
        jd_document_id=body.jd_document_id,
        jd_raw_text=body.jd_raw_text,
        scoring_weights=body.scoring_weights,
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return CareerProjectResponse.model_validate(project)


@router.get("", response_model=list[CareerProjectResponse])
async def list_career_projects(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[CareerProjectResponse]:
    rows = (
        (
            await db.execute(
                select(CareerProject)
                .where(CareerProject.workspace_id == workspace.id)
                .order_by(CareerProject.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [CareerProjectResponse.model_validate(p) for p in rows]


@router.get("/{project_id}", response_model=CareerProjectResponse)
async def get_career_project(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CareerProjectResponse:
    proj = (
        await db.execute(
            select(CareerProject).where(
                CareerProject.id == project_id,
                CareerProject.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Career project not found.")
    return CareerProjectResponse.model_validate(proj)


@router.patch("/{project_id}", response_model=CareerProjectResponse)
async def update_career_project(
    project_id: uuid.UUID,
    body: CareerProjectUpdate,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CareerProjectResponse:
    proj = (
        await db.execute(
            select(CareerProject).where(
                CareerProject.id == project_id,
                CareerProject.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Career project not found.")

    if body.resume_document_id is not None:
        await _verify_doc_in_workspace(db, workspace.id, body.resume_document_id)
        proj.resume_document_id = body.resume_document_id
    if body.jd_document_id is not None:
        await _verify_doc_in_workspace(db, workspace.id, body.jd_document_id)
        proj.jd_document_id = body.jd_document_id
    if body.name is not None:
        proj.name = body.name
    if body.jd_raw_text is not None:
        proj.jd_raw_text = body.jd_raw_text
    if body.scoring_weights is not None:
        proj.scoring_weights = body.scoring_weights

    await db.commit()
    await db.refresh(proj)
    return CareerProjectResponse.model_validate(proj)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_career_project(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> None:
    proj = (
        await db.execute(
            select(CareerProject).where(
                CareerProject.id == project_id,
                CareerProject.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Career project not found.")
    await db.delete(proj)
    await db.commit()
