from __future__ import annotations

from enum import Enum


class DocumentType(str, Enum):
    RESUME = "resume"
    JOB_DESCRIPTION = "job_description"
    OTHER = "other"


class ParsingStatus(str, Enum):
    PENDING = "pending"
    PARSING = "parsing"
    COMPLETED = "completed"
    FAILED = "failed"
    NEEDS_OCR = "needs_ocr"


class EvidenceType(str, Enum):
    SKILL = "skill"
    PROJECT = "project"
    RESPONSIBILITY = "responsibility"
    ACHIEVEMENT = "achievement"
    METRIC = "metric"
    QUALIFICATION = "qualification"
    TOOL = "tool"
    ROLE = "role"
    OUTCOME = "outcome"


class RequirementCategory(str, Enum):
    SKILL = "skill"
    RESPONSIBILITY = "responsibility"
    EXPERIENCE = "experience"
    QUALIFICATION = "qualification"
    TOOL = "tool"
    DOMAIN = "domain"


class RequirementImportance(str, Enum):
    REQUIRED = "required"
    PREFERRED = "preferred"
    BONUS = "bonus"


class MatchCategory(str, Enum):
    DIRECT = "direct"
    EQUIVALENT = "equivalent"
    PARTIAL = "partial"
    MISSING = "missing"
    UNCERTAIN = "uncertain"


class ClaimVerificationState(str, Enum):
    VERIFIED = "verified"
    PARTIALLY_SUPPORTED = "partially_supported"
    UNSUPPORTED = "unsupported"
    USER_EDITED = "user_edited"
    ACCEPTED = "accepted"
    REJECTED = "rejected"


class ReviewAction(str, Enum):
    ACCEPT = "accept"
    EDIT = "edit"
    REJECT = "reject"


class WorkflowState(str, Enum):
    CREATED = "CREATED"
    DOCUMENT_VALIDATION = "DOCUMENT_VALIDATION"
    DOCUMENT_PARSING = "DOCUMENT_PARSING"
    PRIVACY_PREPROCESSING = "PRIVACY_PREPROCESSING"
    EVIDENCE_EXTRACTION = "EVIDENCE_EXTRACTION"
    JD_ANALYSIS = "JD_ANALYSIS"
    SKILL_MATCHING = "SKILL_MATCHING"
    GENERATION = "GENERATION"
    BATTLECARD = "BATTLECARD"
    QUALITY_CHECK = "QUALITY_CHECK"
    COMPLETED = "COMPLETED"
    NEEDS_REVIEW = "NEEDS_REVIEW"
    FAILED = "FAILED"


class AgentRunStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


class CareerOutputType(str, Enum):
    JD_ANALYSIS = "jd_analysis"
    SKILL_GAP = "skill_gap"
    MATCH_SCORE = "match_score"
    TAILORED_RESUME = "tailored_resume"
    INTERVIEW_PREP = "interview_prep"
    COVER_LETTER = "cover_letter"
    BATTLECARD = "battlecard"
    QUALITY_REPORT = "quality_report"


class ApplicationStatus(str, Enum):
    SAVED = "saved"
    APPLIED = "applied"
    INTERVIEW = "interview"
    OFFER = "offer"
    REJECTED = "rejected"


class InterviewSessionStatus(str, Enum):
    ACTIVE = "active"
    COMPLETED = "completed"


class RoadmapTaskStatus(str, Enum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    SKIPPED = "skipped"


class ExportFormat(str, Enum):
    DOCX = "docx"
    PDF = "pdf"


ALLOWED_MIME_TYPES: dict[str, str] = {
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "text/plain": ".txt",
}

PARSER_VERSION = "2.0.0"
WORKFLOW_VERSION = "2.0.0"
