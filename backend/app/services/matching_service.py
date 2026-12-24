from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from app.core.constants import MatchCategory
from app.embeddings.model import cosine_similarity

# Canonical skill normalization table
SKILL_SYNONYMS: dict[str, str] = {
    "py": "python",
    "python3": "python",
    "python 3": "python",
    "js": "javascript",
    "ecmascript": "javascript",
    "ts": "typescript",
    "reactjs": "react",
    "react.js": "react",
    "nextjs": "next.js",
    "nodejs": "node.js",
    "node": "node.js",
    "postgres": "postgresql",
    "psql": "postgresql",
    "pg": "postgresql",
    "k8s": "kubernetes",
    "kube": "kubernetes",
    "tf": "terraform",
    "sklearn": "scikit-learn",
    "scikit learn": "scikit-learn",
    "ml": "machine learning",
    "dl": "deep learning",
    "nlp": "natural language processing",
    "llm": "large language models",
    "llms": "large language models",
    "rest": "rest api",
    "restful": "rest api",
    "restful apis": "rest api",
    "rest apis": "rest api",
    "aws": "amazon web services",
    "gcp": "google cloud platform",
    "cicd": "ci/cd",
    "ci cd": "ci/cd",
    "github actions": "ci/cd",
    "gitlab ci": "ci/cd",
    "docker compose": "docker",
    "containerization": "docker",
    "fastapi": "fastapi",
    "flask": "flask",
    "django": "django",
    "celery": "background workers",
    "arq": "background workers",
    "bullmq": "background workers",
}

# Equivalence families: possessing one provides equivalent-level evidence for another in the same family
EQUIVALENCE_FAMILIES: list[set[str]] = [
    {"postgresql", "mysql", "mariadb", "sql"},
    {"fastapi", "flask", "django", "starlette"},
    {"amazon web services", "google cloud platform", "azure"},
    {"kubernetes", "docker swarm", "ecs"},
    {"background workers", "rabbitmq", "kafka"},
    {"pytorch", "tensorflow", "jax"},
    {"react", "vue", "svelte", "angular"},
    {"pytest", "unittest", "jest"},
]


def normalize_skill(raw: str) -> str:
    cleaned = re.sub(r"\s+", " ", raw.strip().lower())
    return SKILL_SYNONYMS.get(cleaned, cleaned)


def _are_equivalent(skill_a: str, skill_b: str) -> bool:
    norm_a = normalize_skill(skill_a)
    norm_b = normalize_skill(skill_b)
    if norm_a == norm_b:
        return True
    for family in EQUIVALENCE_FAMILIES:
        if norm_a in family and norm_b in family:
            return True
    return False


def _token_set(text: str) -> set[str]:
    return {
        t
        for t in re.findall(r"[a-z0-9+#.]{2,}", text.lower())
        if t not in {"the", "and", "with", "for", "from", "using"}
    }


@dataclass
class MatchCandidateResult:
    requirement_id: Any
    requirement_text: str
    normalized_skill: str | None
    category: str
    importance: str
    match_category: MatchCategory
    best_evidence_id: Any | None
    best_evidence_text: str | None
    similarity_score: float
    confidence: float
    explanation: str


def match_requirements_to_evidence(
    requirements: list[Any],
    evidence_items: list[Any],
) -> list[MatchCandidateResult]:
    """Deterministic + vector hybrid matching of job requirements against atomic resume evidence.

    Separates direct, equivalent, partial, missing, and uncertain matches without double-counting.
    """
    results: list[MatchCandidateResult] = []

    for req in requirements:
        req_skill = normalize_skill(req.normalized_skill or req.requirement_text)
        req_tokens = _token_set(req.requirement_text)
        req_emb = getattr(req, "embedding", None)

        best_ev: Any | None = None
        best_cat = MatchCategory.MISSING
        best_sim = 0.0
        best_conf = 0.0
        best_explanation = f"No supporting resume evidence found for '{req.requirement_text}'."

        # Priority rank for match categories
        rank = {
            MatchCategory.DIRECT: 4,
            MatchCategory.EQUIVALENT: 3,
            MatchCategory.PARTIAL: 2,
            MatchCategory.UNCERTAIN: 1,
            MatchCategory.MISSING: 0,
        }

        for ev in evidence_items:
            ev_text_lower = ev.original_text.lower()
            ev_tokens = _token_set(ev.original_text)
            ev_emb = getattr(ev, "embedding", None)

            sim = cosine_similarity(req_emb, ev_emb) if (req_emb and ev_emb) else 0.0
            overlap = len(req_tokens & ev_tokens) / max(1, len(req_tokens))

            # 1. Direct lexical match on normalized skill or exact phrase
            direct_hit = False
            if req_skill and len(req_skill) >= 2:
                if re.search(rf"(?<![a-z0-9]){re.escape(req_skill)}(?![a-z0-9])", ev_text_lower):
                    direct_hit = True
                else:
                    # Check if any synonym of req_skill appears directly in evidence text
                    for alias, canonical in SKILL_SYNONYMS.items():
                        if canonical == req_skill and re.search(
                            rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", ev_text_lower
                        ):
                            direct_hit = True
                            break

            cat = MatchCategory.MISSING
            conf = 0.0
            explanation = ""

            if direct_hit:
                cat = MatchCategory.DIRECT
                conf = round(min(0.99, max(0.85, sim)), 3)
                explanation = f"Direct match: resume evidence in '{ev.section}' explicitly supports '{req_skill}'."
            else:
                # 2. Check equivalence family match
                equiv_hit = None
                for family in EQUIVALENCE_FAMILIES:
                    if req_skill in family:
                        for peer in family:
                            if peer != req_skill and re.search(
                                rf"(?<![a-z0-9]){re.escape(peer)}(?![a-z0-9])", ev_text_lower
                            ):
                                equiv_hit = peer
                                break
                    if equiv_hit:
                        break

                if equiv_hit:
                    cat = MatchCategory.EQUIVALENT
                    conf = round(min(0.85, max(0.70, sim)), 3)
                    explanation = f"Equivalent match: resume demonstrates '{equiv_hit}', which is closely equivalent to '{req_skill}'."
                elif overlap >= 0.45 or sim >= 0.52:
                    cat = MatchCategory.PARTIAL
                    conf = round(min(0.75, max(overlap, sim)), 3)
                    explanation = (
                        f"Partial match: related experience found in '{ev.section}' (similarity={sim:.2f}), "
                        f"but depth or explicit mention of '{req_skill}' is incomplete."
                    )
                elif overlap >= 0.25 or sim >= 0.35:
                    cat = MatchCategory.UNCERTAIN
                    conf = round(min(0.55, max(overlap, sim)), 3)
                    explanation = (
                        f"Uncertain match: ambiguous overlap with '{ev.section}' (similarity={sim:.2f}); "
                        f"user confirmation recommended."
                    )

            if rank[cat] > rank[best_cat] or (rank[cat] == rank[best_cat] and (sim > best_sim or conf > best_conf)):
                best_cat = cat
                best_ev = ev if cat != MatchCategory.MISSING else None
                best_sim = round(max(sim, overlap if direct_hit else sim), 4)
                best_conf = conf
                best_explanation = explanation if explanation else best_explanation

        results.append(
            MatchCandidateResult(
                requirement_id=req.id,
                requirement_text=req.requirement_text,
                normalized_skill=req_skill,
                category=req.category,
                importance=req.importance,
                match_category=best_cat,
                best_evidence_id=best_ev.id if best_ev is not None else None,
                best_evidence_text=best_ev.original_text if best_ev is not None else None,
                similarity_score=best_sim,
                confidence=best_conf,
                explanation=best_explanation,
            )
        )

    return results
