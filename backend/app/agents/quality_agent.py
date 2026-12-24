from __future__ import annotations

from typing import Any

from app.agents.base import BaseAgent
from app.agents.schemas import QualityClaimFinding, QualityReportOutput
from app.core.constants import ClaimVerificationState
from app.llm.base import TokenUsage
from app.services.verification_service import verify_generated_claim


class QualityAgent(BaseAgent[QualityReportOutput]):
    """Deterministic truthfulness & cross-output consistency auditor.

    Never relies solely on the generating LLM to judge its own factual accuracy.
    """

    name = "quality_agent"
    output_schema = QualityReportOutput

    async def _run(self, context: dict[str, Any]) -> tuple[QualityReportOutput, str, TokenUsage]:
        tailored_resume: dict[str, Any] = context.get("tailored_resume", {})
        evidence_by_id: dict[str, str] = context.get("evidence_by_id", {})
        bullets: list[dict[str, Any]] = tailored_resume.get("bullets", [])

        findings: list[QualityClaimFinding] = []
        verified = 0
        partial = 0
        unsupported = 0
        with_evidence = 0

        for idx, bullet in enumerate(bullets):
            source_ids = [str(eid) for eid in bullet.get("source_evidence_ids", [])]
            source_texts = [evidence_by_id[eid] for eid in source_ids if eid in evidence_by_id]
            if source_texts:
                with_evidence += 1

            result = verify_generated_claim(
                generated_text=bullet.get("rewritten_text", ""),
                source_evidence_texts=source_texts,
            )

            if result.state == ClaimVerificationState.VERIFIED:
                verified += 1
            elif result.state == ClaimVerificationState.PARTIALLY_SUPPORTED:
                partial += 1
            else:
                unsupported += 1

            findings.append(
                QualityClaimFinding(
                    claim_index=idx,
                    generated_text=bullet.get("rewritten_text", ""),
                    verification_state=result.state.value,
                    reasons=result.reasons,
                    invented_metrics=result.invented_metrics,
                    invented_tools=result.invented_tools,
                )
            )

        total = len(bullets)
        unsupported_rate = round(unsupported / total, 4) if total > 0 else 0.0
        coverage_rate = round(with_evidence / total, 4) if total > 0 else 1.0

        affected_stages: list[str] = []
        consistency_notes: list[str] = []

        if unsupported > 0:
            affected_stages.append("RESUME_GENERATION")
            consistency_notes.append(
                f"Detected {unsupported} unsupported resume claim(s) introducing facts absent from source evidence."
            )
        if total == 0:
            consistency_notes.append("No resume bullets were generated; verify source resume content.")

        passed = unsupported == 0
        output = QualityReportOutput(
            passed=passed,
            total_claims=total,
            verified_claims=verified,
            partially_supported_claims=partial,
            unsupported_claims=unsupported,
            unsupported_claim_rate=unsupported_rate,
            evidence_coverage_rate=coverage_rate,
            affected_stages=affected_stages,
            findings=findings,
            consistency_notes=consistency_notes,
        )
        return output, "deterministic-verifier-v2", TokenUsage()
