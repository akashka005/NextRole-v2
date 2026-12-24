from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import MatchCategory, RoadmapTaskStatus
from app.core.exceptions import NotFoundError
from app.db.models.career_tools import Roadmap, RoadmapTask
from app.db.models.evidence import EvidenceMatch, JobRequirement
from app.db.models.workspace import CareerProject


class RoadmapService:
    """Converts missing and partial skill gaps into a prioritized, time-adjusted learning plan."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def generate_roadmap(
        self,
        *,
        workspace_id: uuid.UUID,
        project_id: uuid.UUID,
        target_date: date | None = None,
        available_hours_per_week: int = 8,
    ) -> tuple[Roadmap, list[RoadmapTask]]:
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

        # Load missing & partial matches joined with requirements
        rows = (
            await self.db.execute(
                select(EvidenceMatch, JobRequirement)
                .join(JobRequirement, EvidenceMatch.job_requirement_id == JobRequirement.id)
                .where(
                    EvidenceMatch.career_project_id == project_id,
                    EvidenceMatch.workspace_id == workspace_id,
                    EvidenceMatch.match_category.in_(
                        [
                            MatchCategory.MISSING.value,
                            MatchCategory.PARTIAL.value,
                            MatchCategory.UNCERTAIN.value,
                        ]
                    ),
                )
            )
        ).all()

        # Prioritize required missing > required partial > preferred missing > preferred partial
        def _sort_key(pair: Any) -> tuple[int, int]:
            match, req = pair
            imp_rank = 0 if req.importance == "required" else 1
            cat_rank = 0 if match.match_category == MatchCategory.MISSING.value else 1
            return (imp_rank, cat_rank)

        sorted_gaps = sorted(rows, key=_sort_key)

        days_available = max(7, (target_date - date.today()).days) if target_date else 28
        total_budget_hours = max(6, int((days_available / 7.0) * available_hours_per_week))

        roadmap = Roadmap(
            workspace_id=workspace_id,
            career_project_id=project_id,
            target_date=target_date,
            available_hours_per_week=available_hours_per_week,
            status="active",
            summary=(
                f"Adaptive learning roadmap targeting {len(sorted_gaps)} identified skill gap(s) "
                f"with ~{total_budget_hours} estimated preparation hours."
            ),
        )
        self.db.add(roadmap)
        await self.db.flush()

        tasks: list[RoadmapTask] = []
        seen_skills: set[str] = set()
        for idx, (match, req) in enumerate(sorted_gaps, start=1):
            skill_label = (req.normalized_skill or req.requirement_text).strip()
            if skill_label.lower() in seen_skills:
                continue
            seen_skills.add(skill_label.lower())

            priority = "high" if req.importance == "required" else "medium"
            effort = 6 if match.match_category == MatchCategory.MISSING.value else 3
            task = RoadmapTask(
                roadmap_id=roadmap.id,
                skill_or_objective=skill_label,
                priority=priority,
                priority_rank=idx,
                rationale=(
                    f"Classified as '{match.match_category}' for a {req.importance} requirement: {req.requirement_text}"
                ),
                estimated_effort_hours=effort,
                prerequisites=["Core role fundamentals"],
                suggested_resources=[
                    f"Official documentation and architecture guide for {skill_label}",
                    f"Hands-on tutorial covering production patterns in {skill_label}",
                ],
                practical_exercise=(
                    f"Build a small, testable mini-project or module demonstrating {skill_label} "
                    f"and document the design tradeoffs."
                ),
                completion_criteria=(
                    f"Able to implement core workflows in {skill_label} and explain tradeoffs in an interview."
                ),
                status=RoadmapTaskStatus.TODO.value,
            )
            self.db.add(task)
            tasks.append(task)

        await self.db.commit()
        await self.db.refresh(roadmap)
        for t in tasks:
            await self.db.refresh(t)
        return roadmap, tasks

    async def list_roadmaps(
        self, workspace_id: uuid.UUID, project_id: uuid.UUID
    ) -> list[tuple[Roadmap, list[RoadmapTask]]]:
        roadmaps = list(
            (
                await self.db.execute(
                    select(Roadmap)
                    .where(
                        Roadmap.workspace_id == workspace_id,
                        Roadmap.career_project_id == project_id,
                    )
                    .order_by(Roadmap.created_at.desc())
                )
            )
            .scalars()
            .all()
        )
        out: list[tuple[Roadmap, list[RoadmapTask]]] = []
        for rm in roadmaps:
            tasks = list(
                (
                    await self.db.execute(
                        select(RoadmapTask)
                        .where(RoadmapTask.roadmap_id == rm.id)
                        .order_by(RoadmapTask.priority_rank.asc())
                    )
                )
                .scalars()
                .all()
            )
            out.append((rm, tasks))
        return out

    async def update_task_status(
        self,
        *,
        workspace_id: uuid.UUID,
        roadmap_id: uuid.UUID,
        task_id: uuid.UUID,
        status: RoadmapTaskStatus,
    ) -> RoadmapTask:
        rm = (
            await self.db.execute(
                select(Roadmap).where(
                    Roadmap.id == roadmap_id,
                    Roadmap.workspace_id == workspace_id,
                )
            )
        ).scalar_one_or_none()
        if rm is None:
            raise NotFoundError("Roadmap not found.")

        task = (
            await self.db.execute(
                select(RoadmapTask).where(
                    RoadmapTask.id == task_id,
                    RoadmapTask.roadmap_id == roadmap_id,
                )
            )
        ).scalar_one_or_none()
        if task is None:
            raise NotFoundError("Roadmap task not found.")

        task.status = status.value
        await self.db.commit()
        await self.db.refresh(task)
        return task
