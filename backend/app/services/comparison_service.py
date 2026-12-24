from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import CareerOutputType
from app.core.exceptions import NotFoundError, ValidationError
from app.db.models.career_tools import Comparison
from app.db.models.evidence import CareerOutput
from app.db.models.workspace import CareerProject


class ComparisonService:
    """Compares multiple Career Projects (JDs) against a candidate's resume using consistent scores."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create_comparison(
        self,
        *,
        workspace_id: uuid.UUID,
        career_project_ids: list[uuid.UUID],
    ) -> Comparison:
        if len(career_project_ids) < 2:
            raise ValidationError("At least two career projects are required for a comparison.")

        projects = list(
            (
                await self.db.execute(
                    select(CareerProject).where(
                        CareerProject.id.in_(career_project_ids),
                        CareerProject.workspace_id == workspace_id,
                    )
                )
            )
            .scalars()
            .all()
        )
        if len(projects) != len(set(career_project_ids)):
            raise NotFoundError("One or more career projects were not found in this workspace.")

        rankings: list[dict[str, Any]] = []
        resume_doc_id = projects[0].resume_document_id

        for proj in projects:
            score_out = (
                await self.db.execute(
                    select(CareerOutput)
                    .where(
                        CareerOutput.career_project_id == proj.id,
                        CareerOutput.output_type == CareerOutputType.MATCH_SCORE.value,
                    )
                    .order_by(CareerOutput.version.desc())
                    .limit(1)
                )
            ).scalar_one_or_none()

            overall = float(score_out.payload.get("overall_score", 0.0)) if score_out else 0.0
            missing = score_out.payload.get("missing_requirements", []) if score_out else []
            summary_counts = score_out.payload.get("match_summary", {}) if score_out else {}

            rankings.append(
                {
                    "career_project_id": str(proj.id),
                    "project_name": proj.name,
                    "overall_score": overall,
                    "match_summary": summary_counts,
                    "missing_count": len(missing),
                    "top_missing_requirements": missing[:5],
                    "explanation": (
                        f"Scored {overall}/100 with {summary_counts.get('direct', 0)} direct matches "
                        f"and {len(missing)} missing requirement(s)."
                        if score_out
                        else "Career pack has not been executed for this project yet."
                    ),
                }
            )

        rankings.sort(key=lambda r: r["overall_score"], reverse=True)
        for rank_idx, item in enumerate(rankings, start=1):
            item["rank"] = rank_idx

        top = rankings[0]
        comp = Comparison(
            workspace_id=workspace_id,
            resume_document_id=resume_doc_id,
            career_project_ids=[str(pid) for pid in career_project_ids],
            ranking_results=rankings,
            summary=(f"Strongest evidence-backed alignment: '{top['project_name']}' ({top['overall_score']}/100)."),
        )
        self.db.add(comp)
        await self.db.commit()
        await self.db.refresh(comp)
        return comp

    async def get_comparison(self, workspace_id: uuid.UUID, comparison_id: uuid.UUID) -> Comparison:
        comp = (
            await self.db.execute(
                select(Comparison).where(
                    Comparison.id == comparison_id,
                    Comparison.workspace_id == workspace_id,
                )
            )
        ).scalar_one_or_none()
        if comp is None:
            raise NotFoundError("Comparison not found.")
        return comp
