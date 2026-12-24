from __future__ import annotations

import json
import re
import uuid
from typing import Any, TypeVar

from pydantic import BaseModel

from app.llm.base import LLMProvider, LLMResponse, TokenUsage

T = TypeVar("T", bound=BaseModel)

KNOWN_SKILLS = [
    "python",
    "fastapi",
    "postgresql",
    "pgvector",
    "redis",
    "docker",
    "kubernetes",
    "sqlalchemy",
    "pydantic",
    "react",
    "typescript",
    "javascript",
    "aws",
    "gcp",
    "sql",
    "pytorch",
    "scikit-learn",
    "machine learning",
    "nlp",
    "rest api",
    "graphql",
    "git",
    "ci/cd",
    "linux",
    "pytest",
    "celery",
    "arq",
    "microservices",
    "distributed systems",
]


def _extract_skills_from_text(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    for skill in KNOWN_SKILLS:
        if re.search(rf"(?<![a-z0-9]){re.escape(skill)}(?![a-z0-9])", lower):
            found.append(skill)
    return found


class MockLLMProvider(LLMProvider):
    """Deterministic, evidence-grounded local provider used in tests and offline dev."""

    async def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
        model: str | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
        correlation_id: str = "",
        context_hint: dict[str, Any] | None = None,
    ) -> tuple[T, LLMResponse]:
        ctx = context_hint or {}
        schema_name = schema.__name__
        data = self._build_payload(schema_name, user_prompt, ctx)
        validated = schema.model_validate(data)
        raw_str = json.dumps(data)
        prompt_tokens = max(10, len(user_prompt.split()))
        completion_tokens = max(10, len(raw_str.split()))
        return validated, LLMResponse(
            content=raw_str,
            model=model or "mock-deterministic-v2",
            usage=TokenUsage(
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                total_tokens=prompt_tokens + completion_tokens,
            ),
            correlation_id=correlation_id or str(uuid.uuid4()),
            raw_json=data,
        )

    def _build_payload(self, schema_name: str, user_prompt: str, ctx: dict[str, Any]) -> dict[str, Any]:
        if schema_name == "JobAnalysisOutput":
            jd_text = ctx.get("jd_text", user_prompt)
            skills = _extract_skills_from_text(jd_text) or ["python", "sql", "rest api"]
            lines = [ln.strip("-•* ") for ln in jd_text.splitlines() if len(ln.strip()) > 15]
            title = lines[0][:80] if lines else "Backend Software Engineer"
            required = skills[: max(1, (len(skills) * 2) // 3)]
            preferred = skills[len(required) :]
            requirements = [
                {
                    "requirement_text": f"Proficiency in {s}",
                    "category": "skill",
                    "importance": "required",
                    "normalized_skill": s,
                }
                for s in required
            ] + [
                {
                    "requirement_text": f"Experience with {s}",
                    "category": "tool",
                    "importance": "preferred",
                    "normalized_skill": s,
                }
                for s in preferred
            ]
            return {
                "role_title": title,
                "seniority": "senior" if "senior" in jd_text.lower() else "mid",
                "required_skills": required,
                "preferred_skills": preferred,
                "responsibilities": lines[1:5] or ["Design and build reliable backend services"],
                "tools_and_technologies": skills,
                "qualifications": ["Relevant engineering experience"],
                "keywords": skills,
                "requirements": requirements,
            }

        if schema_name == "TailoredResumeOutput":
            evidence_items: list[dict[str, Any]] = ctx.get("evidence_items", [])
            bullets = []
            for ev in evidence_items[:8]:
                orig = ev["original_text"].strip()
                if not orig:
                    continue
                # Truthful rewrite: improve action clarity without inventing any metrics/tools
                rewritten = orig
                if rewritten.lower().startswith("worked on "):
                    rewritten = "Contributed to " + rewritten[len("worked on ") :]
                elif rewritten.lower().startswith("helped "):
                    rewritten = "Collaborated to " + rewritten[len("helped ") :]
                bullets.append(
                    {
                        "section": ev.get("section") or "experience",
                        "original_text": orig,
                        "rewritten_text": rewritten,
                        "source_evidence_ids": [str(ev["id"])],
                        "transformation_description": "Clarified phrasing while preserving all source facts.",
                    }
                )
            return {
                "summary": "Evidence-grounded tailored resume emphasizing verified role-aligned experience.",
                "section_order": ["summary", "experience", "projects", "skills", "education"],
                "bullets": bullets,
            }

        if schema_name == "InterviewPrepOutput":
            role = ctx.get("role_title", "Target Role")
            missing = ctx.get("missing_skills", [])
            matched = ctx.get("matched_skills", [])
            return {
                "technical_questions": [
                    {
                        "question": f"Walk through how you applied {s} in a production project.",
                        "category": "technical",
                        "suggested_framework": "Context -> Architecture -> Tradeoffs -> Verified Result",
                        "grounded_facts": [f"Resume references {s}"],
                        "general_guidance": "Focus on concrete design tradeoffs and testing.",
                    }
                    for s in (matched[:3] or ["backend architecture"])
                ],
                "behavioral_questions": [
                    {
                        "question": f"Describe a challenging technical issue you resolved relevant to {role}.",
                        "category": "behavioral",
                        "suggested_framework": "STAR (Situation, Task, Action, Result)",
                        "grounded_facts": [],
                        "general_guidance": "Stick strictly to outcomes you personally delivered.",
                    }
                ],
                "project_deep_dive_questions": [
                    {
                        "question": "Which project on your resume best demonstrates readiness for this role and why?",
                        "category": "project_deep_dive",
                        "suggested_framework": "Problem -> Constraints -> Your Contributions -> Lessons",
                        "grounded_facts": [],
                        "general_guidance": "Highlight your individual scope vs. team scope.",
                    }
                ],
                "revision_topics": missing[:5] or ["System design fundamentals"],
            }

        if schema_name == "CoverLetterOutput":
            role = ctx.get("role_title", "Target Role")
            matched = ctx.get("matched_skills", [])
            evidence_ids = [str(e["id"]) for e in ctx.get("evidence_items", [])[:3]]
            skills_str = ", ".join(matched[:4]) if matched else "relevant technical skills"
            return {
                "cover_letter": (
                    f"Dear Hiring Team,\n\n"
                    f"I am writing to express my interest in the {role} position. "
                    f"My background includes hands-on experience with {skills_str}, as documented in my resume.\n\n"
                    f"I would welcome the opportunity to discuss how my verified experience aligns with your team's goals.\n\n"
                    f"Best regards,\nCandidate"
                ),
                "recruiter_outreach": (
                    f"Hello, I recently reviewed the {role} opening and noticed strong alignment with my experience in {skills_str}. "
                    f"I would appreciate the chance to connect and share my background."
                ),
                "referral_request": (
                    f"Hi, I am preparing an application for the {role} role based on my experience in {skills_str}. "
                    f"If you are comfortable sharing any advice or referring my application, I would greatly appreciate it."
                ),
                "follow_up_message": (
                    f"Hello, I wanted to follow up on my application for the {role} position and reiterate my interest."
                ),
                "source_evidence_ids": evidence_ids,
            }

        if schema_name == "BattlecardOutput":
            role = ctx.get("role_title", "Target Role")
            matched = ctx.get("matched_skills", [])
            missing = ctx.get("missing_skills", [])
            return {
                "role_summary": f"Concise interview battlecard for {role}.",
                "top_requirements": (matched + missing)[:5] or ["Core engineering skills"],
                "strongest_matches": [
                    f"Verified evidence supporting {s}" for s in (matched[:4] or ["core experience"])
                ],
                "project_highlights": [ev["original_text"][:140] for ev in ctx.get("evidence_items", [])[:3]],
                "star_story_prompts": [
                    "Prepare a STAR story covering your most relevant system design or delivery milestone.",
                    "Prepare a STAR story covering debugging, reliability, or cross-team collaboration.",
                ],
                "weak_areas_and_reminders": [f"Gap to address honestly: {s}" for s in missing[:4]]
                or ["Be ready to discuss scope boundaries clearly."],
                "interviewer_questions": [
                    "What are the most important technical milestones for this role in the first 90 days?",
                    "How does the team balance feature velocity with reliability and maintainability?",
                ],
            }

        if schema_name == "MockInterviewEvalOutput":
            answer = ctx.get("user_response", "")
            word_count = len(answer.split())
            depth = min(5, max(2, word_count // 15 + 2))
            clarity = 4 if word_count >= 12 else 3
            return {
                "technical_correctness": 4,
                "relevance": 4,
                "depth": depth,
                "clarity": clarity,
                "evidence_usage": 4 if word_count >= 20 else 3,
                "feedback": (
                    "Clear response. Strengthen it further by anchoring your explanation in a concrete "
                    "example from your verified resume projects and explaining key tradeoffs."
                ),
                "follow_up_question": "What specific tradeoff or failure mode did you encounter in that work, and how did you verify the fix?",
                "coaching_note": "Coaching feedback only — not a hiring prediction.",
            }

        return {}
