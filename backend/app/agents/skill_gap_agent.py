from __future__ import annotations

from typing import Any

from app.agents.base import BaseAgent
from app.agents.schemas import SkillGapReportOutput
from app.core.constants import MatchCategory
from app.llm.base import TokenUsage
from app.services.matching_service import match_requirements_to_evidence
from app.services.scoring_service import calculate_explainable_match_score


class SkillGapAgent(BaseAgent[SkillGapReportOutput]):
    """Deterministic + vector hybrid skill-gap analysis and explainable scoring agent."""

    name = "skill_gap_agent"
    output_schema = SkillGapReportOutput

    async def _run(self, context: dict[str, Any]) -> tuple[SkillGapReportOutput, str, TokenUsage]:
        requirements = context["requirements"]
        evidence_items = context["evidence_rows"]
        jd_keywords: list[str] = context.get("jd_keywords", [])
        custom_weights: dict[str, float] | None = context.get("scoring_weights")

        match_results = match_requirements_to_evidence(requirements, evidence_items)

        match_dicts: list[dict[str, Any]] = []
        matched_skills: list[str] = []
        missing_skills: list[str] = []
        uncertain_skills: list[str] = []

        for m in match_results:
            d = {
                "job_requirement_id": str(m.requirement_id),
                "requirement_text": m.requirement_text,
                "normalized_skill": m.normalized_skill,
                "category": m.category,
                "importance": m.importance,
                "match_category": m.match_category.value,
                "best_evidence_id": str(m.best_evidence_id) if m.best_evidence_id else None,
                "best_evidence_text": m.best_evidence_text,
                "similarity_score": m.similarity_score,
                "confidence": m.confidence,
                "explanation": m.explanation,
            }
            match_dicts.append(d)

            label = m.normalized_skill or m.requirement_text
            if m.match_category in {MatchCategory.DIRECT, MatchCategory.EQUIVALENT}:
                if label not in matched_skills:
                    matched_skills.append(label)
            elif m.match_category == MatchCategory.MISSING:
                if label not in missing_skills:
                    missing_skills.append(label)
            elif m.match_category == MatchCategory.UNCERTAIN:
                if label not in uncertain_skills:
                    uncertain_skills.append(label)

        evidence_dicts = [
            {
                "id": str(ev.id),
                "section": ev.section,
                "evidence_type": ev.evidence_type,
                "original_text": ev.original_text,
            }
            for ev in evidence_items
        ]

        score_report = calculate_explainable_match_score(
            matches=match_dicts,
            evidence_items=evidence_dicts,
            jd_keywords=jd_keywords,
            custom_weights=custom_weights,
        )

        output = SkillGapReportOutput(
            matches=match_dicts,
            match_score=score_report,
            matched_skills=matched_skills,
            missing_skills=missing_skills,
            uncertain_skills=uncertain_skills,
        )
        return output, "deterministic+embeddings", TokenUsage()
