from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.core.constants import ClaimVerificationState

# Extracts numbers, percentages, currency, multipliers, and scale indicators
NUMBER_TOKEN_RE = re.compile(
    r"(?:\$\s*\d+(?:[.,]\d+)?(?:\s*[kmb])?|\b\d+(?:[.,]\d+)?(?:\s*(?:%|x|ms|s|k|m|b|\+))?(?![a-z0-9]))",
    re.I,
)

SCALE_WORDS = {"million", "millions", "billion", "billions", "thousand", "thousands", "hundreds"}

KNOWN_TECH_TERMS = {
    "python",
    "java",
    "javascript",
    "typescript",
    "go",
    "golang",
    "rust",
    "c++",
    "c#",
    "fastapi",
    "django",
    "flask",
    "react",
    "angular",
    "vue",
    "next.js",
    "node.js",
    "postgresql",
    "postgres",
    "mysql",
    "mongodb",
    "redis",
    "elasticsearch",
    "kafka",
    "rabbitmq",
    "docker",
    "kubernetes",
    "k8s",
    "terraform",
    "aws",
    "gcp",
    "azure",
    "graphql",
    "pytorch",
    "tensorflow",
    "scikit-learn",
    "spark",
    "airflow",
    "snowflake",
    "databricks",
    "pgvector",
    "sqlalchemy",
    "celery",
    "arq",
    "whisper",
    "langchain",
}

INFLATED_LEADERSHIP_TERMS = {
    "architected",
    "founded",
    "directed",
    "spearheaded",
    "headed",
    "managed a team",
    "led a team",
    "owned end-to-end",
}

MODEST_SOURCE_TERMS = {"worked on", "assisted", "helped", "contributed", "supported", "participated"}


@dataclass
class ClaimVerificationResult:
    state: ClaimVerificationState
    reasons: list[str] = field(default_factory=list)
    invented_metrics: list[str] = field(default_factory=list)
    invented_tools: list[str] = field(default_factory=list)
    inflation_flags: list[str] = field(default_factory=list)


def _extract_numbers(text: str) -> set[str]:
    return {m.group(0).strip().lower().replace(" ", "") for m in NUMBER_TOKEN_RE.finditer(text)}


def _extract_tech_terms(text: str) -> set[str]:
    lower = text.lower()
    found: set[str] = set()
    for term in KNOWN_TECH_TERMS:
        if re.search(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", lower):
            found.add(term)
    return found


def verify_generated_claim(
    generated_text: str,
    source_evidence_texts: list[str],
) -> ClaimVerificationResult:
    """Deterministically check whether a generated resume claim is grounded in its source evidence.

    Detects:
    - Missing source evidence provenance
    - Invented metrics, percentages, currency, or scale words absent from source
    - Invented tools/technologies absent from source
    - Seniority / ownership inflation (e.g. 'worked on' -> 'architected')
    """
    if not source_evidence_texts or not any(s.strip() for s in source_evidence_texts):
        return ClaimVerificationResult(
            state=ClaimVerificationState.UNSUPPORTED,
            reasons=["Claim has no linked source evidence."],
        )

    combined_source = " ".join(source_evidence_texts)
    combined_source_lower = combined_source.lower()
    gen_lower = generated_text.lower()

    reasons: list[str] = []

    # 1. Check invented numbers / metrics / scale words
    src_numbers = _extract_numbers(combined_source)
    gen_numbers = _extract_numbers(generated_text)
    invented_metrics = sorted(gen_numbers - src_numbers)

    for word in SCALE_WORDS:
        if re.search(rf"\b{word}\b", gen_lower) and not re.search(rf"\b{word}\b", combined_source_lower):
            invented_metrics.append(word)

    if invented_metrics:
        reasons.append(f"Introduces metrics/numbers not present in source evidence: {invented_metrics}")

    # 2. Check invented tools/technologies
    src_tech = _extract_tech_terms(combined_source)
    gen_tech = _extract_tech_terms(generated_text)
    invented_tools = sorted(gen_tech - src_tech)
    if invented_tools:
        reasons.append(f"Introduces tools/technologies not present in source evidence: {invented_tools}")

    # 3. Check seniority / ownership inflation
    inflation_flags: list[str] = []
    source_is_modest = any(m in combined_source_lower for m in MODEST_SOURCE_TERMS)
    for term in INFLATED_LEADERSHIP_TERMS:
        if term in gen_lower and term not in combined_source_lower:
            if source_is_modest or term in {"founded", "managed a team", "led a team", "directed"}:
                inflation_flags.append(term)
    if inflation_flags:
        reasons.append(f"Inflates ownership/seniority beyond source wording: {inflation_flags}")

    if invented_metrics or invented_tools:
        return ClaimVerificationResult(
            state=ClaimVerificationState.UNSUPPORTED,
            reasons=reasons,
            invented_metrics=invented_metrics,
            invented_tools=invented_tools,
            inflation_flags=inflation_flags,
        )

    if inflation_flags:
        return ClaimVerificationResult(
            state=ClaimVerificationState.PARTIALLY_SUPPORTED,
            reasons=reasons,
            inflation_flags=inflation_flags,
        )

    return ClaimVerificationResult(
        state=ClaimVerificationState.VERIFIED,
        reasons=["Claim is supported by linked source evidence with no invented metrics or tools."],
    )
