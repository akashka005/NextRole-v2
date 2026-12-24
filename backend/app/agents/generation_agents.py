from __future__ import annotations

import json
from typing import Any

from app.agents.base import BaseAgent
from app.agents.schemas import (
    BattlecardOutput,
    CoverLetterOutput,
    InterviewPrepOutput,
    TailoredResumeOutput,
)
from app.core.security import delimit_untrusted_content
from app.llm.base import TokenUsage
from app.llm.prompts.registry import (
    BATTLECARD_AGENT_SYSTEM,
    COVER_LETTER_AGENT_SYSTEM,
    INTERVIEW_AGENT_SYSTEM,
    RESUME_AGENT_SYSTEM,
)


class ResumeAgent(BaseAgent[TailoredResumeOutput]):
    name = "resume_agent"
    output_schema = TailoredResumeOutput

    async def _run(self, context: dict[str, Any]) -> tuple[TailoredResumeOutput, str, TokenUsage]:
        evidence_items: list[dict[str, Any]] = context["evidence_items"]
        jd_analysis: dict[str, Any] = context["jd_analysis"]
        quality_feedback: list[str] = context.get("quality_feedback", [])

        feedback_block = ""
        if quality_feedback:
            feedback_block = (
                "\nPrevious quality check flagged these issues — fix ALL of them without inventing facts:\n"
                + "\n".join(f"- {fb}" for fb in quality_feedback)
            )

        user_prompt = (
            f"Target role: {jd_analysis.get('role_title', 'Target Role')}\n"
            f"Required skills: {', '.join(jd_analysis.get('required_skills', []))}\n"
            f"{feedback_block}\n\n"
            "Rewrite and order the candidate's bullets strictly grounded in the Evidence Map below. "
            "Every bullet MUST cite one or more exact IDs from the Evidence Map.\n"
            + delimit_untrusted_content("evidence_map", json.dumps(evidence_items[:25], indent=2))
        )

        output, resp = await self.llm.generate_json(
            system_prompt=RESUME_AGENT_SYSTEM,
            user_prompt=user_prompt,
            schema=TailoredResumeOutput,
            correlation_id=str(context.get("correlation_id", "")),
            context_hint={
                "evidence_items": evidence_items,
                "role_title": jd_analysis.get("role_title", "Target Role"),
            },
        )
        return output, resp.model, resp.usage


class InterviewAgent(BaseAgent[InterviewPrepOutput]):
    name = "interview_agent"
    output_schema = InterviewPrepOutput

    async def _run(self, context: dict[str, Any]) -> tuple[InterviewPrepOutput, str, TokenUsage]:
        jd_analysis: dict[str, Any] = context["jd_analysis"]
        skill_gap: dict[str, Any] = context["skill_gap"]
        evidence_items: list[dict[str, Any]] = context["evidence_items"]

        user_prompt = (
            f"Role: {jd_analysis.get('role_title', 'Target Role')}\n"
            f"Matched skills: {', '.join(skill_gap.get('matched_skills', []))}\n"
            f"Missing skills: {', '.join(skill_gap.get('missing_skills', []))}\n\n"
            + delimit_untrusted_content("evidence_map", json.dumps(evidence_items[:15], indent=2))
        )

        output, resp = await self.llm.generate_json(
            system_prompt=INTERVIEW_AGENT_SYSTEM,
            user_prompt=user_prompt,
            schema=InterviewPrepOutput,
            correlation_id=str(context.get("correlation_id", "")),
            context_hint={
                "role_title": jd_analysis.get("role_title", "Target Role"),
                "matched_skills": skill_gap.get("matched_skills", []),
                "missing_skills": skill_gap.get("missing_skills", []),
            },
        )
        return output, resp.model, resp.usage


class CoverLetterAgent(BaseAgent[CoverLetterOutput]):
    name = "cover_letter_agent"
    output_schema = CoverLetterOutput

    async def _run(self, context: dict[str, Any]) -> tuple[CoverLetterOutput, str, TokenUsage]:
        jd_analysis: dict[str, Any] = context["jd_analysis"]
        skill_gap: dict[str, Any] = context["skill_gap"]
        evidence_items: list[dict[str, Any]] = context["evidence_items"]

        user_prompt = (
            f"Role: {jd_analysis.get('role_title', 'Target Role')}\n"
            f"Matched skills: {', '.join(skill_gap.get('matched_skills', []))}\n\n"
            + delimit_untrusted_content("evidence_map", json.dumps(evidence_items[:15], indent=2))
        )

        output, resp = await self.llm.generate_json(
            system_prompt=COVER_LETTER_AGENT_SYSTEM,
            user_prompt=user_prompt,
            schema=CoverLetterOutput,
            correlation_id=str(context.get("correlation_id", "")),
            context_hint={
                "role_title": jd_analysis.get("role_title", "Target Role"),
                "matched_skills": skill_gap.get("matched_skills", []),
                "evidence_items": evidence_items,
            },
        )
        return output, resp.model, resp.usage


class BattlecardAgent(BaseAgent[BattlecardOutput]):
    name = "battlecard_agent"
    output_schema = BattlecardOutput

    async def _run(self, context: dict[str, Any]) -> tuple[BattlecardOutput, str, TokenUsage]:
        jd_analysis: dict[str, Any] = context["jd_analysis"]
        skill_gap: dict[str, Any] = context["skill_gap"]
        evidence_items: list[dict[str, Any]] = context["evidence_items"]

        user_prompt = (
            f"Role: {jd_analysis.get('role_title', 'Target Role')}\n"
            f"Required skills: {', '.join(jd_analysis.get('required_skills', []))}\n"
            f"Matched skills: {', '.join(skill_gap.get('matched_skills', []))}\n"
            f"Missing skills: {', '.join(skill_gap.get('missing_skills', []))}\n\n"
            + delimit_untrusted_content("evidence_highlights", json.dumps(evidence_items[:10], indent=2))
        )

        output, resp = await self.llm.generate_json(
            system_prompt=BATTLECARD_AGENT_SYSTEM,
            user_prompt=user_prompt,
            schema=BattlecardOutput,
            correlation_id=str(context.get("correlation_id", "")),
            context_hint={
                "role_title": jd_analysis.get("role_title", "Target Role"),
                "matched_skills": skill_gap.get("matched_skills", []),
                "missing_skills": skill_gap.get("missing_skills", []),
                "evidence_items": evidence_items,
            },
        )
        return output, resp.model, resp.usage
