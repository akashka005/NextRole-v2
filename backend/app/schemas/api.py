from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.core.constants import (
    ApplicationStatus,
    ExportFormat,
    ReviewAction,
    RoadmapTaskStatus,
)


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Workspaces ---
class WorkspaceCreateRequest(BaseModel):
    label: str | None = Field(default=None, max_length=120)
    retention_days: int | None = Field(default=None, ge=1, le=3650)


class WorkspaceResponse(ORMModel):
    id: uuid.UUID
    label: str | None
    retention_days: int
    last_activity_at: datetime
    created_at: datetime


class WorkspaceCreateResponse(WorkspaceResponse):
    workspace_token: str
    notice: str = "Store this workspace credential securely. It is shown only once and grants access to this workspace."


class WorkspaceRetentionUpdate(BaseModel):
    retention_days: int = Field(ge=1, le=3650)


# --- Documents ---
class DocumentResponse(ORMModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    document_type: str
    original_filename: str
    mime_type: str
    file_size_bytes: int
    content_hash: str
    parsing_status: str
    parser_version: str
    page_count: int
    ats_report: dict[str, Any] | None = None
    error_message: str | None = None
    created_at: datetime


class DocumentStatusResponse(BaseModel):
    id: uuid.UUID
    parsing_status: str
    page_count: int
    error_message: str | None = None
    ats_report: dict[str, Any] | None = None


# --- Career Projects ---
class CareerProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    resume_document_id: uuid.UUID | None = None
    jd_document_id: uuid.UUID | None = None
    jd_raw_text: str | None = None
    scoring_weights: dict[str, float] | None = None


class CareerProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    resume_document_id: uuid.UUID | None = None
    jd_document_id: uuid.UUID | None = None
    jd_raw_text: str | None = None
    scoring_weights: dict[str, float] | None = None


class CareerProjectResponse(ORMModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    name: str
    resume_document_id: uuid.UUID | None
    jd_document_id: uuid.UUID | None
    workflow_status: str
    current_stage: str | None
    error_summary: str | None
    scoring_weights: dict[str, float] | None
    created_at: datetime
    updated_at: datetime


# --- Career Pack ---
class CareerPackStartRequest(BaseModel):
    force_restart: bool = False
    run_sync: bool = False  # Allows deterministic synchronous execution in local/dev/test when desired


class CareerPackStartResponse(BaseModel):
    project_id: uuid.UUID
    job_id: str
    workflow_status: str
    execution_mode: str


class CareerPackStatusResponse(BaseModel):
    project_id: uuid.UUID
    workflow_status: str
    current_stage: str | None
    error_summary: str | None
    completed_stages: list[str]
    agent_runs: list[dict[str, Any]]


class CareerPackOutputsResponse(BaseModel):
    project_id: uuid.UUID
    workflow_status: str
    outputs: dict[str, Any]


# --- Evidence & Claims & Reviews ---
class EvidenceResponse(ORMModel):
    id: uuid.UUID
    source_document_id: uuid.UUID
    evidence_type: str
    original_text: str
    section: str | None
    page_number: int | None
    start_offset: int | None
    end_offset: int | None
    extracted_attributes: dict[str, Any]
    confidence: float
    review_status: str


class ClaimResponse(ORMModel):
    id: uuid.UUID
    career_project_id: uuid.UUID
    claim_type: str
    section: str | None
    original_text: str | None
    generated_text: str
    user_edited_text: str | None
    transformation_description: str | None
    verification_state: str
    verification_details: dict[str, Any]
    source_evidence_ids: list[uuid.UUID] = Field(default_factory=list)


class ReviewCreateRequest(BaseModel):
    claim_id: uuid.UUID
    action: ReviewAction
    user_edited_text: str | None = None
    notes: str | None = None


class ClaimPatchRequest(BaseModel):
    action: ReviewAction
    user_edited_text: str | None = None
    notes: str | None = None


class ReviewDecisionResponse(ORMModel):
    id: uuid.UUID
    generated_claim_id: uuid.UUID
    decision: str
    original_text: str | None
    proposed_text: str
    user_edited_text: str | None
    notes: str | None
    created_at: datetime


# --- Mock Interviews ---
class InterviewStartRequest(BaseModel):
    focus: str = Field(default="mixed", max_length=64)
    max_questions: int = Field(default=5, ge=1, le=20)


class InterviewResponseSubmit(BaseModel):
    user_response: str = Field(min_length=1, max_length=10000)


class InterviewResponseItem(ORMModel):
    id: uuid.UUID
    question_index: int
    question: str
    user_response: str
    feedback: str
    evaluation_dimensions: dict[str, Any]
    follow_up_question: str | None
    created_at: datetime


class InterviewSessionResponse(ORMModel):
    id: uuid.UUID
    career_project_id: uuid.UUID
    status: str
    current_question: str | None
    question_count: int
    performance_summary: dict[str, Any] | None
    responses: list[InterviewResponseItem] = Field(default_factory=list)
    created_at: datetime


# --- Roadmaps ---
class RoadmapCreateRequest(BaseModel):
    target_date: date | None = None
    available_hours_per_week: int = Field(default=8, ge=1, le=80)


class RoadmapTaskPatchRequest(BaseModel):
    status: RoadmapTaskStatus


class RoadmapTaskResponse(ORMModel):
    id: uuid.UUID
    skill_or_objective: str
    priority: str
    priority_rank: int
    rationale: str
    estimated_effort_hours: int
    prerequisites: list[str]
    suggested_resources: list[str]
    practical_exercise: str
    completion_criteria: str
    status: str


class RoadmapResponse(ORMModel):
    id: uuid.UUID
    career_project_id: uuid.UUID
    target_date: date | None
    available_hours_per_week: int
    status: str
    summary: str | None
    tasks: list[RoadmapTaskResponse] = Field(default_factory=list)
    created_at: datetime


# --- Applications ---
class ApplicationCreate(BaseModel):
    career_project_id: uuid.UUID | None = None
    company: str = Field(min_length=1, max_length=200)
    role: str = Field(min_length=1, max_length=200)
    job_url: str | None = Field(default=None, max_length=500)
    status: ApplicationStatus = ApplicationStatus.SAVED
    notes: str | None = None


class ApplicationUpdate(BaseModel):
    company: str | None = Field(default=None, max_length=200)
    role: str | None = Field(default=None, max_length=200)
    job_url: str | None = Field(default=None, max_length=500)
    status: ApplicationStatus | None = None
    notes: str | None = None


class ApplicationResponse(ORMModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    career_project_id: uuid.UUID | None
    company: str
    role: str
    job_url: str | None
    status: str
    status_history: list[dict[str, Any]]
    notes: str | None
    applied_at: datetime | None
    created_at: datetime
    updated_at: datetime


# --- Comparisons ---
class ComparisonCreateRequest(BaseModel):
    career_project_ids: list[uuid.UUID] = Field(min_length=2, max_length=20)


class ComparisonResponse(ORMModel):
    id: uuid.UUID
    workspace_id: uuid.UUID
    resume_document_id: uuid.UUID | None
    career_project_ids: list[str]
    ranking_results: list[dict[str, Any]]
    summary: str | None
    created_at: datetime


# --- Exports ---
class ExportCreateRequest(BaseModel):
    export_format: ExportFormat = ExportFormat.DOCX
    include_verified_unreviewed: bool = True


class ExportRecordResponse(ORMModel):
    id: uuid.UUID
    career_project_id: uuid.UUID
    export_format: str
    output_version: int
    filename: str
    file_size_bytes: int
    included_claim_ids: list[str]
    created_at: datetime
