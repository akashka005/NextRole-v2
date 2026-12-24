from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.db.models.career_tools import InterviewSession
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.schemas.api import (
    InterviewResponseItem,
    InterviewResponseSubmit,
    InterviewSessionResponse,
    InterviewStartRequest,
)
from app.services.interview_service import MockInterviewService

router = APIRouter(tags=["interviews"])


@router.post(
    "/career-projects/{project_id}/interviews",
    response_model=InterviewSessionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def start_interview_session(
    project_id: uuid.UUID,
    body: InterviewStartRequest | None = None,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> InterviewSessionResponse:
    req = body or InterviewStartRequest()
    session = await MockInterviewService(db).start_session(
        workspace_id=workspace.id,
        project_id=project_id,
        focus=req.focus,
        max_questions=req.max_questions,
    )
    return InterviewSessionResponse(
        id=session.id,
        career_project_id=session.career_project_id,
        status=session.status,
        current_question=session.current_question,
        question_count=session.question_count,
        performance_summary=session.performance_summary,
        responses=[],
        created_at=session.created_at,
    )


@router.get(
    "/career-projects/{project_id}/interviews",
    response_model=list[InterviewSessionResponse],
)
async def list_interview_sessions(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[InterviewSessionResponse]:
    svc = MockInterviewService(db)
    sessions = (
        await db.execute(
            select(InterviewSession)
            .where(
                InterviewSession.career_project_id == project_id,
                InterviewSession.workspace_id == workspace.id,
            )
            .order_by(InterviewSession.created_at.desc())
        )
    ).scalars().all()
    results: list[InterviewSessionResponse] = []
    for sess in sessions:
        s, resps = await svc.get_session(workspace.id, sess.id)
        results.append(
            InterviewSessionResponse(
                id=s.id,
                career_project_id=s.career_project_id,
                status=s.status,
                current_question=s.current_question,
                question_count=s.question_count,
                performance_summary=s.performance_summary,
                responses=[InterviewResponseItem.model_validate(r) for r in resps],
                created_at=s.created_at,
            )
        )
    return results


@router.get("/interviews/{session_id}", response_model=InterviewSessionResponse)
async def get_interview_session(
    session_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> InterviewSessionResponse:
    session, responses = await MockInterviewService(db).get_session(workspace.id, session_id)
    return InterviewSessionResponse(
        id=session.id,
        career_project_id=session.career_project_id,
        status=session.status,
        current_question=session.current_question,
        question_count=session.question_count,
        performance_summary=session.performance_summary,
        responses=[InterviewResponseItem.model_validate(r) for r in responses],
        created_at=session.created_at,
    )


@router.post(
    "/interviews/{session_id}/responses",
    response_model=InterviewResponseItem,
    status_code=status.HTTP_201_CREATED,
)
async def submit_interview_response(
    session_id: uuid.UUID,
    body: InterviewResponseSubmit,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> InterviewResponseItem:
    _, resp_row = await MockInterviewService(db).submit_response(
        workspace_id=workspace.id,
        session_id=session_id,
        user_response=body.user_response,
    )
    return InterviewResponseItem.model_validate(resp_row)


@router.post("/interviews/{session_id}/complete", response_model=InterviewSessionResponse)
async def complete_interview_session(
    session_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> InterviewSessionResponse:
    svc = MockInterviewService(db)
    session = await svc.complete_session(workspace.id, session_id)
    _, responses = await svc.get_session(workspace.id, session_id)
    return InterviewSessionResponse(
        id=session.id,
        career_project_id=session.career_project_id,
        status=session.status,
        current_question=session.current_question,
        question_count=session.question_count,
        performance_summary=session.performance_summary,
        responses=[InterviewResponseItem.model_validate(r) for r in responses],
        created_at=session.created_at,
    )
