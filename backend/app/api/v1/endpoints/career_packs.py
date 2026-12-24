from __future__ import annotations

import asyncio
import json
import uuid
from collections.abc import AsyncGenerator

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.core.constants import WorkflowState
from app.core.exceptions import NotFoundError
from app.db.models.evidence import CareerOutput
from app.db.models.workflow import AgentRun, WorkflowCheckpoint, WorkflowEvent
from app.db.models.workspace import CareerProject, Workspace
from app.db.session import get_db, get_session_factory
from app.orchestration.events import emit_workflow_event
from app.orchestration.workflow import CareerPackOrchestrator
from app.schemas.api import (
    CareerPackOutputsResponse,
    CareerPackStartRequest,
    CareerPackStartResponse,
    CareerPackStatusResponse,
)
from app.workers.broker import enqueue_career_pack_job

router = APIRouter(prefix="/career-projects", tags=["career-packs"])


async def _get_owned_project(db: AsyncSession, workspace_id: uuid.UUID, project_id: uuid.UUID) -> CareerProject:
    proj = (
        await db.execute(
            select(CareerProject).where(
                CareerProject.id == project_id,
                CareerProject.workspace_id == workspace_id,
            )
        )
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Career project not found.")
    return proj


async def _run_in_background_session(project_id: uuid.UUID, force_restart: bool) -> None:
    factory = get_session_factory()
    async with factory() as db:
        await CareerPackOrchestrator(db).run(project_id, force_restart=force_restart)


@router.post("/{project_id}/career-pack", response_model=CareerPackStartResponse)
async def start_career_pack(
    project_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    body: CareerPackStartRequest | None = None,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CareerPackStartResponse:
    req = body or CareerPackStartRequest()
    proj = await _get_owned_project(db, workspace.id, project_id)

    await emit_workflow_event(
        db,
        workspace_id=workspace.id,
        career_project_id=proj.id,
        event_type="workflow.created",
        stage="CREATED",
        status="queued",
        metadata={"force_restart": req.force_restart},
    )

    if req.run_sync:
        proj = await CareerPackOrchestrator(db).run(proj.id, force_restart=req.force_restart)
        return CareerPackStartResponse(
            project_id=proj.id,
            job_id=f"sync:{proj.id}",
            workflow_status=proj.workflow_status,
            execution_mode="sync",
        )

    job_id = await enqueue_career_pack_job(str(proj.id), force_restart=req.force_restart)
    if job_id is not None:
        return CareerPackStartResponse(
            project_id=proj.id,
            job_id=job_id,
            workflow_status=proj.workflow_status,
            execution_mode="arq_worker",
        )

    # Graceful fallback to FastAPI BackgroundTasks when Redis is not running locally
    background_tasks.add_task(_run_in_background_session, proj.id, req.force_restart)
    return CareerPackStartResponse(
        project_id=proj.id,
        job_id=f"bg:{proj.id}",
        workflow_status=proj.workflow_status,
        execution_mode="background_task",
    )


@router.get("/{project_id}/career-pack", response_model=CareerPackOutputsResponse)
async def get_career_pack(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CareerPackOutputsResponse:
    proj = await _get_owned_project(db, workspace.id, project_id)
    rows = (
        (
            await db.execute(
                select(CareerOutput)
                .where(
                    CareerOutput.career_project_id == proj.id,
                    CareerOutput.workspace_id == workspace.id,
                )
                .order_by(CareerOutput.version.asc())
            )
        )
        .scalars()
        .all()
    )

    latest_by_type: dict[str, dict[str, object]] = {}
    for row in rows:
        latest_by_type[row.output_type] = {
            "id": str(row.id),
            "version": row.version,
            "validation_status": row.validation_status,
            "model_version": row.model_version,
            "prompt_version": row.prompt_version,
            "payload": row.payload,
            "created_at": row.created_at.isoformat(),
        }

    return CareerPackOutputsResponse(
        project_id=proj.id,
        workflow_status=proj.workflow_status,
        outputs=latest_by_type,
    )


@router.get("/{project_id}/career-pack/status", response_model=CareerPackStatusResponse)
async def get_career_pack_status(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CareerPackStatusResponse:
    proj = await _get_owned_project(db, workspace.id, project_id)
    cps = (
        (
            await db.execute(
                select(WorkflowCheckpoint)
                .where(WorkflowCheckpoint.career_project_id == proj.id)
                .order_by(WorkflowCheckpoint.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    runs = (
        (
            await db.execute(
                select(AgentRun).where(AgentRun.career_project_id == proj.id).order_by(AgentRun.created_at.asc())
            )
        )
        .scalars()
        .all()
    )

    return CareerPackStatusResponse(
        project_id=proj.id,
        workflow_status=proj.workflow_status,
        current_stage=proj.current_stage,
        error_summary=proj.error_summary,
        completed_stages=[c.completed_stage for c in cps],
        agent_runs=[
            {
                "id": str(r.id),
                "agent_name": r.agent_name,
                "stage_name": r.stage_name,
                "status": r.status,
                "attempt_number": r.attempt_number,
                "model_name": r.model_name,
                "prompt_version": r.prompt_version,
                "total_tokens": r.total_tokens,
                "latency_ms": r.latency_ms,
                "error_details": r.error_details,
            }
            for r in runs
        ],
    )


@router.get("/{project_id}/events")
async def stream_career_pack_events(
    project_id: uuid.UUID,
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
    since_seq: int = Query(default=0, ge=0),
    follow: bool = Query(default=False),
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> StreamingResponse:
    """Workspace-authorized SSE stream with Last-Event-ID / sequence replay."""
    proj = await _get_owned_project(db, workspace.id, project_id)
    start_seq = since_seq
    if last_event_id and last_event_id.isdigit():
        start_seq = max(start_seq, int(last_event_id))

    async def event_generator() -> AsyncGenerator[str, None]:
        cursor = start_seq
        terminal_states = {
            WorkflowState.COMPLETED.value,
            WorkflowState.NEEDS_REVIEW.value,
            WorkflowState.FAILED.value,
        }
        factory = get_session_factory()
        for _ in range(120):
            async with factory() as poll_db:
                events = (
                    (
                        await poll_db.execute(
                            select(WorkflowEvent)
                            .where(
                                WorkflowEvent.career_project_id == proj.id,
                                WorkflowEvent.workspace_id == workspace.id,
                                WorkflowEvent.sequence_num > cursor,
                            )
                            .order_by(WorkflowEvent.sequence_num.asc())
                        )
                    )
                    .scalars()
                    .all()
                )

                for ev in events:
                    cursor = ev.sequence_num
                    payload = {
                        "event_id": ev.sequence_num,
                        "workflow_id": str(proj.id),
                        "event_type": ev.event_type,
                        "stage": ev.stage,
                        "status": ev.status,
                        "metadata": ev.metadata_payload,
                        "timestamp": ev.created_at.isoformat(),
                    }
                    yield f"id: {ev.sequence_num}\nevent: {ev.event_type}\ndata: {json.dumps(payload)}\n\n"

                current_proj = (
                    await poll_db.execute(select(CareerProject).where(CareerProject.id == proj.id))
                ).scalar_one_or_none()

                if not follow or (current_proj and current_proj.workflow_status in terminal_states):
                    break
            await asyncio.sleep(0.5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
