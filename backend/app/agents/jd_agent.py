from __future__ import annotations

from typing import Any

from app.agents.base import BaseAgent
from app.agents.schemas import JobAnalysisOutput
from app.core.logging import get_logger
from app.core.security import delimit_untrusted_content, detect_prompt_injection
from app.llm.base import TokenUsage
from app.llm.prompts.registry import JD_AGENT_SYSTEM
from app.services.matching_service import normalize_skill

logger = get_logger(__name__)


class JDAgent(BaseAgent[JobAnalysisOutput]):
    name = "jd_agent"
    output_schema = JobAnalysisOutput

    async def _run(self, context: dict[str, Any]) -> tuple[JobAnalysisOutput, str, TokenUsage]:
        jd_text: str = context["jd_text"]
        injections = detect_prompt_injection(jd_text)
        if injections:
            logger.warning(
                "prompt_injection_detected_in_jd",
                pattern_count=len(injections),
                project_id=str(context.get("project_id", "")),
            )

        user_prompt = (
            "Analyze the following job description and extract structured, normalized requirements.\n\n"
            + delimit_untrusted_content("job_description", jd_text)
        )

        output, resp = await self.llm.generate_json(
            system_prompt=JD_AGENT_SYSTEM,
            user_prompt=user_prompt,
            schema=JobAnalysisOutput,
            correlation_id=str(context.get("correlation_id", "")),
            context_hint={"jd_text": jd_text},
        )

        # Normalize skill identifiers deterministically
        for req in output.requirements:
            if req.normalized_skill:
                req.normalized_skill = normalize_skill(req.normalized_skill)
            else:
                req.normalized_skill = normalize_skill(req.requirement_text)

        return output, resp.model, resp.usage
