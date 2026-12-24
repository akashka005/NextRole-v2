from __future__ import annotations

import uuid
from typing import Any

from app.core.logging import get_logger
from app.db.session import get_session_factory
from app.orchestration.workflow import CareerPackOrchestrator
from app.services.workspace_service import WorkspaceService

logger = get_logger(__name__)


async def run_career_pack_task(ctx: dict[str, Any], project_id: str, force_restart: bool = False) -> dict[str, Any]:
    """arq background task executing the Career Pack state machine."""
    logger.info("worker_career_pack_started", project_id=project_id, force_restart=force_restart)
    factory = get_session_factory()
    async with factory() as db:
        orchestrator = CareerPackOrchestrator(db)
        project = await orchestrator.run(uuid.UUID(project_id), force_restart=force_restart)
        return {
            "project_id": str(project.id),
            "workflow_status": project.workflow_status,
        }


async def purge_expired_workspaces_task(ctx: dict[str, Any]) -> dict[str, int]:
    """Periodic retention task purging inactive workspaces and their stored files."""
    factory = get_session_factory()
    async with factory() as db:
        purged = await WorkspaceService(db).purge_expired_workspaces()
        logger.info("retention_purge_completed", purged_workspaces=purged)
        return {"purged_workspaces": purged}
