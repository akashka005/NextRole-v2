from __future__ import annotations

from typing import Any

from app.core.config import get_settings
from app.core.constants import EvidenceType, MatchCategory, RequirementCategory, RequirementImportance

MATCH_CREDIT: dict[str, float] = {
    MatchCategory.DIRECT.value: 1.0,
    MatchCategory.EQUIVALENT.value: 0.80,
    MatchCategory.PARTIAL.value: 0.45,
    MatchCategory.UNCERTAIN.value: 0.20,
    MatchCategory.MISSING.value: 0.0,
}

IMPORTANCE_MULTIPLIER: dict[str, float] = {
    RequirementImportance.REQUIRED.value: 1.5,
    RequirementImportance.PREFERRED.value: 1.0,
    RequirementImportance.BONUS.value: 0.6,
}


def calculate_explainable_match_score(
    *,
    matches: list[dict[str, Any]],
    evidence_items: list[dict[str, Any]],
    jd_keywords: list[str],
    custom_weights: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Deterministic, configurable, explainable alignment score.

    Scores are computed strictly by application logic — never invented by an LLM.
    """
    settings = get_settings()
    weights = dict(custom_weights) if custom_weights else dict(settings.score_weights)
    w_sum = sum(weights.values())
    if w_sum <= 0:
        weights = {"skills": 0.40, "experience": 0.30, "projects": 0.20, "keywords": 0.10}
    else:
        weights = {k: v / w_sum for k, v in weights.items()}

    # 1. Skills alignment (weighted by required vs preferred, deduplicated by normalized_skill)
    skill_matches = [
        m for m in matches if m.get("category") in {RequirementCategory.SKILL.value, RequirementCategory.TOOL.value}
    ] or matches

    seen_skills: set[str] = set()
    skill_num = 0.0
    skill_den = 0.0
    for m in skill_matches:
        key = (m.get("normalized_skill") or m.get("requirement_text") or "").lower().strip()
        if key in seen_skills:
            continue
        seen_skills.add(key)
        imp = IMPORTANCE_MULTIPLIER.get(m.get("importance", "required"), 1.0)
        credit = MATCH_CREDIT.get(m.get("match_category", "missing"), 0.0)
        skill_num += credit * imp
        skill_den += imp

    skills_score = round((skill_num / skill_den) * 100, 1) if skill_den > 0 else 0.0

    # 2. Experience relevance (proportion of matched evidence originating from experience/role/achievement)
    matched_ev_ids = {
        str(m["best_evidence_id"])
        for m in matches
        if m.get("best_evidence_id")
        and m.get("match_category")
        in {
            MatchCategory.DIRECT.value,
            MatchCategory.EQUIVALENT.value,
            MatchCategory.PARTIAL.value,
        }
    }
    exp_evidence = [
        e
        for e in evidence_items
        if (e.get("section") == "experience")
        or e.get("evidence_type")
        in {
            EvidenceType.RESPONSIBILITY.value,
            EvidenceType.ACHIEVEMENT.value,
            EvidenceType.ROLE.value,
            EvidenceType.METRIC.value,
        }
    ]
    exp_matched_count = sum(1 for e in exp_evidence if str(e.get("id")) in matched_ev_ids)
    if exp_evidence:
        # Blend matched-evidence density with overall requirement coverage
        req_coverage = sum(MATCH_CREDIT.get(m.get("match_category", "missing"), 0.0) for m in matches) / max(
            1, len(matches)
        )
        density = min(1.0, exp_matched_count / max(1, min(len(exp_evidence), len(matches))))
        experience_score = round((0.55 * req_coverage + 0.45 * density) * 100, 1)
    else:
        experience_score = 0.0

    # 3. Project relevance
    proj_evidence = [
        e
        for e in evidence_items
        if e.get("section") == "projects" or e.get("evidence_type") == EvidenceType.PROJECT.value
    ]
    if proj_evidence:
        proj_matched = sum(1 for e in proj_evidence if str(e.get("id")) in matched_ev_ids)
        proj_ratio = min(1.0, (proj_matched + 0.5) / max(1, min(len(proj_evidence), 3)))
        project_score = round(min(100.0, proj_ratio * 100), 1)
    else:
        # If no separate Projects section, fall back partially to experience alignment
        project_score = round(experience_score * 0.7, 1)

    # 4. Keyword alignment (presence of normalized JD keywords in resume evidence — deduplicated, not frequency-gamed)
    full_ev_text = " ".join(e.get("original_text", "") for e in evidence_items).lower()
    unique_kw = list(dict.fromkeys(k.strip().lower() for k in jd_keywords if k.strip()))
    if unique_kw:
        kw_hits = sum(1 for kw in unique_kw if kw in full_ev_text)
        keyword_score = round((kw_hits / len(unique_kw)) * 100, 1)
    else:
        keyword_score = skills_score

    overall = round(
        skills_score * weights.get("skills", 0.40)
        + experience_score * weights.get("experience", 0.30)
        + project_score * weights.get("projects", 0.20)
        + keyword_score * weights.get("keywords", 0.10),
        1,
    )

    counts = {cat.value: 0 for cat in MatchCategory}
    for m in matches:
        c = m.get("match_category", MatchCategory.MISSING.value)
        counts[c] = counts.get(c, 0) + 1

    dimensions = [
        {
            "dimension": "skills_alignment",
            "score": skills_score,
            "weight": round(weights.get("skills", 0.40), 3),
            "weighted_contribution": round(skills_score * weights.get("skills", 0.40), 1),
            "explanation": (
                f"Evaluated {len(seen_skills)} unique required/preferred skills: "
                f"{counts['direct']} direct, {counts['equivalent']} equivalent, "
                f"{counts['partial']} partial, {counts['missing']} missing."
            ),
        },
        {
            "dimension": "experience_relevance",
            "score": experience_score,
            "weight": round(weights.get("experience", 0.30), 3),
            "weighted_contribution": round(experience_score * weights.get("experience", 0.30), 1),
            "explanation": (
                f"{exp_matched_count} of {len(exp_evidence)} experience evidence items directly align with role requirements."
            ),
        },
        {
            "dimension": "project_relevance",
            "score": project_score,
            "weight": round(weights.get("projects", 0.20), 3),
            "weighted_contribution": round(project_score * weights.get("projects", 0.20), 1),
            "explanation": (
                f"Evaluated {len(proj_evidence)} project evidence records against target role requirements."
                if proj_evidence
                else "No dedicated Projects section detected; scored conservatively from experience evidence."
            ),
        },
        {
            "dimension": "keyword_alignment",
            "score": keyword_score,
            "weight": round(weights.get("keywords", 0.10), 3),
            "weighted_contribution": round(keyword_score * weights.get("keywords", 0.10), 1),
            "explanation": (
                f"Checked {len(unique_kw)} unique role keywords against resume evidence (deduplicated, non-frequency-gamed)."
            ),
        },
    ]

    return {
        "overall_score": overall,
        "weights": weights,
        "match_summary": counts,
        "dimensions": dimensions,
        "missing_requirements": [
            m["requirement_text"] for m in matches if m.get("match_category") == MatchCategory.MISSING.value
        ],
        "uncertain_requirements": [
            m["requirement_text"] for m in matches if m.get("match_category") == MatchCategory.UNCERTAIN.value
        ],
        "disclaimer": (
            "Deterministic evidence-alignment estimate based on configurable weights; "
            "not a prediction of hiring outcome."
        ),
    }
