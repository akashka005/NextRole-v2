from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.models.workflow import WorkflowEvent

logger = get_logger(__name__)


async def emit_workflow_event(
    db: AsyncSession,
    *,
    workspace_id: uuid.UUID,
    career_project_id: uuid.UUID,
    event_type: str,
    stage: str | None = None,
    status: str = "info",
    metadata: dict[str, Any] | None = None,
) -> WorkflowEvent:
    """Persist a safe, workspace-scoped workflow event with a monotonic per-project sequence number."""
    stmt = select(func.coalesce(func.max(WorkflowEvent.sequence_num), 0)).where(
        WorkflowEvent.career_project_id == career_project_id
    )
    current_max = (await db.execute(stmt)).scalar_one()

    event = WorkflowEvent(
        workspace_id=workspace_id,
        career_project_id=career_project_id,
        sequence_num=int(current_max) + 1,
        event_type=event_type,
        stage=stage,
        status=status,
        metadata_payload=metadata or {},
    )
    db.add(event)
    await db.commit()
    await db.refresh(event)

    logger.info(
        "workflow_event",
        event_type=event_type,
        stage=stage,
        status=status,
        project_id=str(career_project_id),
        sequence_num=event.sequence_num,
    )
    return event
