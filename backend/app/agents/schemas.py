from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class ExtractedRequirement(BaseModel):
    requirement_text: str
    category: str = "skill"
    importance: str = "required"
    normalized_skill: str | None = None


class JobAnalysisOutput(BaseModel):
    role_title: str
    seniority: str = "mid"
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    tools_and_technologies: list[str] = Field(default_factory=list)
    qualifications: list[str] = Field(default_factory=list)
    keywords: list[str] = Field(default_factory=list)
    requirements: list[ExtractedRequirement] = Field(default_factory=list)


class TailoredBullet(BaseModel):
    section: str = "experience"
    original_text: str
    rewritten_text: str
    source_evidence_ids: list[str] = Field(default_factory=list)
    transformation_description: str = ""


class TailoredResumeOutput(BaseModel):
    summary: str
    section_order: list[str] = Field(default_factory=list)
    bullets: list[TailoredBullet] = Field(default_factory=list)


class InterviewQuestionItem(BaseModel):
    question: str
    category: str
    suggested_framework: str = ""
    grounded_facts: list[str] = Field(default_factory=list)
    general_guidance: str = ""


class InterviewPrepOutput(BaseModel):
    technical_questions: list[InterviewQuestionItem] = Field(default_factory=list)
    behavioral_questions: list[InterviewQuestionItem] = Field(default_factory=list)
    project_deep_dive_questions: list[InterviewQuestionItem] = Field(default_factory=list)
    revision_topics: list[str] = Field(default_factory=list)


class CoverLetterOutput(BaseModel):
    cover_letter: str
    recruiter_outreach: str
    referral_request: str
    follow_up_message: str
    source_evidence_ids: list[str] = Field(default_factory=list)


class BattlecardOutput(BaseModel):
    role_summary: str
    top_requirements: list[str] = Field(default_factory=list)
    strongest_matches: list[str] = Field(default_factory=list)
    project_highlights: list[str] = Field(default_factory=list)
    star_story_prompts: list[str] = Field(default_factory=list)
    weak_areas_and_reminders: list[str] = Field(default_factory=list)
    interviewer_questions: list[str] = Field(default_factory=list)


class QualityClaimFinding(BaseModel):
    claim_index: int
    generated_text: str
    verification_state: str
    reasons: list[str] = Field(default_factory=list)
    invented_metrics: list[str] = Field(default_factory=list)
    invented_tools: list[str] = Field(default_factory=list)


class QualityReportOutput(BaseModel):
    passed: bool
    total_claims: int
    verified_claims: int
    partially_supported_claims: int
    unsupported_claims: int
    unsupported_claim_rate: float
    evidence_coverage_rate: float
    affected_stages: list[str] = Field(default_factory=list)
    findings: list[QualityClaimFinding] = Field(default_factory=list)
    consistency_notes: list[str] = Field(default_factory=list)


class MockInterviewEvalOutput(BaseModel):
    technical_correctness: int = Field(ge=1, le=5)
    relevance: int = Field(ge=1, le=5)
    depth: int = Field(ge=1, le=5)
    clarity: int = Field(ge=1, le=5)
    evidence_usage: int = Field(ge=1, le=5)
    feedback: str
    follow_up_question: str
    coaching_note: str = "Coaching feedback only — not a hiring prediction."


class SkillGapReportOutput(BaseModel):
    matches: list[dict[str, Any]] = Field(default_factory=list)
    match_score: dict[str, Any] = Field(default_factory=dict)
    matched_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    uncertain_skills: list[str] = Field(default_factory=list)
