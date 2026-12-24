from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.schemas import MockInterviewEvalOutput
from app.core.constants import CareerOutputType, InterviewSessionStatus
from app.core.exceptions import NotFoundError, ValidationError
from app.core.security import delimit_untrusted_content
from app.db.models.career_tools import InterviewResponse, InterviewSession
from app.db.models.evidence import CareerOutput
from app.db.models.workspace import CareerProject
from app.llm.base import LLMProvider
from app.llm.factory import get_llm_provider
from app.llm.prompts.registry import MOCK_INTERVIEW_EVAL_SYSTEM


class MockInterviewService:
    """Interactive one-question-at-a-time mock interview coach."""

    def __init__(self, db: AsyncSession, llm: LLMProvider | None = None) -> None:
        self.db = db
        self.llm = llm or get_llm_provider()

    async def start_session(
        self,
        *,
        workspace_id: uuid.UUID,
        project_id: uuid.UUID,
        focus: str = "mixed",
        max_questions: int = 5,
    ) -> InterviewSession:
        proj = (
            await self.db.execute(
                select(CareerProject).where(
                    CareerProject.id == project_id,
                    CareerProject.workspace_id == workspace_id,
                )
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Career project not found.")

        # Pull opening question from generated InterviewPrep if available
        prep_out = (
            await self.db.execute(
                select(CareerOutput)
                .where(
                    CareerOutput.career_project_id == project_id,
                    CareerOutput.output_type == CareerOutputType.INTERVIEW_PREP.value,
                )
                .order_by(CareerOutput.version.desc())
                .limit(1)
            )
        ).scalar_one_or_none()

        opening_q = (
            f"To start our interview for {proj.name}, walk me through the most technically "
            f"challenging project on your resume and the specific decisions you owned."
        )
        if prep_out and prep_out.payload:
            tech_qs = prep_out.payload.get("technical_questions", [])
            if tech_qs and isinstance(tech_qs[0], dict) and tech_qs[0].get("question"):
                opening_q = str(tech_qs[0]["question"])

        session = InterviewSession(
            workspace_id=workspace_id,
            career_project_id=project_id,
            session_config={"focus": focus, "max_questions": max_questions},
            status=InterviewSessionStatus.ACTIVE.value,
            current_question=opening_q,
            question_count=1,
        )
        self.db.add(session)
        await self.db.commit()
        await self.db.refresh(session)
        return session

    async def get_session(
        self, workspace_id: uuid.UUID, session_id: uuid.UUID
    ) -> tuple[InterviewSession, list[InterviewResponse]]:
        session = (
            await self.db.execute(
                select(InterviewSession).where(
                    InterviewSession.id == session_id,
                    InterviewSession.workspace_id == workspace_id,
                )
            )
        ).scalar_one_or_none()
        if session is None:
            raise NotFoundError("Interview session not found.")

        responses = list(
            (
                await self.db.execute(
                    select(InterviewResponse)
                    .where(InterviewResponse.session_id == session.id)
                    .order_by(InterviewResponse.question_index.asc())
                )
            )
            .scalars()
            .all()
        )
        return session, responses

    async def submit_response(
        self,
        *,
        workspace_id: uuid.UUID,
        session_id: uuid.UUID,
        user_response: str,
    ) -> tuple[InterviewSession, InterviewResponse]:
        session, existing = await self.get_session(workspace_id, session_id)
        if session.status != InterviewSessionStatus.ACTIVE.value:
            raise ValidationError("Interview session is already completed.")
        if not user_response.strip():
            raise ValidationError("Response text cannot be empty.")

        question = session.current_question or "Tell me about your relevant experience."
        user_prompt = f"Interview question: {question}\n\n" + delimit_untrusted_content(
            "candidate_answer", user_response
        )

        eval_out, _ = await self.llm.generate_json(
            system_prompt=MOCK_INTERVIEW_EVAL_SYSTEM,
            user_prompt=user_prompt,
            schema=MockInterviewEvalOutput,
            context_hint={"question": question, "user_response": user_response},
        )

        resp_row = InterviewResponse(
            session_id=session.id,
            question_index=len(existing) + 1,
            question=question,
            user_response=user_response.strip(),
            feedback=eval_out.feedback,
            evaluation_dimensions={
                "technical_correctness": eval_out.technical_correctness,
                "relevance": eval_out.relevance,
                "depth": eval_out.depth,
                "clarity": eval_out.clarity,
                "evidence_usage": eval_out.evidence_usage,
                "coaching_note": eval_out.coaching_note,
            },
            follow_up_question=eval_out.follow_up_question,
        )
        self.db.add(resp_row)

        max_q = int(session.session_config.get("max_questions", 5))
        if len(existing) + 1 >= max_q:
            session.current_question = None
        else:
            session.current_question = eval_out.follow_up_question
            session.question_count = len(existing) + 2

        await self.db.commit()
        await self.db.refresh(session)
        await self.db.refresh(resp_row)
        return session, resp_row

    async def complete_session(self, workspace_id: uuid.UUID, session_id: uuid.UUID) -> InterviewSession:
        session, responses = await self.get_session(workspace_id, session_id)
        dims = ("technical_correctness", "relevance", "depth", "clarity", "evidence_usage")
        averages: dict[str, float] = {}
        for d in dims:
            vals = [float(r.evaluation_dimensions[d]) for r in responses if d in r.evaluation_dimensions]
            averages[d] = round(sum(vals) / len(vals), 2) if vals else 0.0

        overall = round(sum(averages.values()) / len(dims), 2) if responses else 0.0
        session.status = InterviewSessionStatus.COMPLETED.value
        session.current_question = None
        session.performance_summary = {
            "questions_answered": len(responses),
            "dimension_averages": averages,
            "overall_coaching_score": overall,
            "disclaimer": "Coaching summary to guide preparation — not a hiring prediction.",
        }
        await self.db.commit()
        await self.db.refresh(session)
        return session
