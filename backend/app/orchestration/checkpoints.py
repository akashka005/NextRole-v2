from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import WORKFLOW_VERSION
from app.db.models.workflow import WorkflowCheckpoint


async def get_completed_checkpoints(
    db: AsyncSession,
    career_project_id: uuid.UUID,
) -> dict[str, WorkflowCheckpoint]:
    stmt = (
        select(WorkflowCheckpoint)
        .where(WorkflowCheckpoint.career_project_id == career_project_id)
        .order_by(WorkflowCheckpoint.created_at.asc())
    )
    rows = (await db.execute(stmt)).scalars().all()
    return {row.completed_stage: row for row in rows}


async def save_checkpoint(
    db: AsyncSession,
    *,
    workspace_id: uuid.UUID,
    career_project_id: uuid.UUID,
    completed_stage: str,
    input_hash: str | None = None,
    state_snapshot: dict[str, Any] | None = None,
) -> WorkflowCheckpoint:
    stmt = select(WorkflowCheckpoint).where(
        WorkflowCheckpoint.career_project_id == career_project_id,
        WorkflowCheckpoint.completed_stage == completed_stage,
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        existing.input_hash = input_hash
        existing.state_snapshot = state_snapshot or {}
        existing.workflow_version = WORKFLOW_VERSION
        await db.commit()
        await db.refresh(existing)
        return existing

    cp = WorkflowCheckpoint(
        workspace_id=workspace_id,
        career_project_id=career_project_id,
        workflow_version=WORKFLOW_VERSION,
        completed_stage=completed_stage,
        input_hash=input_hash,
        state_snapshot=state_snapshot or {},
    )
    db.add(cp)
    await db.commit()
    await db.refresh(cp)
    return cp
