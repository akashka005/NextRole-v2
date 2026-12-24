from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.constants import (
    ApplicationStatus,
    ExportFormat,
    InterviewSessionStatus,
    RoadmapTaskStatus,
)
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.db.types import JSONType


class InterviewSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "interview_sessions"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    session_config: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default=InterviewSessionStatus.ACTIVE.value, nullable=False)
    current_question: Mapped[str | None] = mapped_column(Text, nullable=True)
    question_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    performance_summary: Mapped[dict[str, Any] | None] = mapped_column(JSONType, nullable=True)

    responses: Mapped[list[InterviewResponse]] = relationship(
        back_populates="session", cascade="all, delete-orphan", order_by="InterviewResponse.created_at"
    )


class InterviewResponse(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "interview_responses"

    session_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("interview_sessions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    question_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    user_response: Mapped[str] = mapped_column(Text, nullable=False)
    feedback: Mapped[str] = mapped_column(Text, nullable=False)
    evaluation_dimensions: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    follow_up_question: Mapped[str | None] = mapped_column(Text, nullable=True)

    session: Mapped[InterviewSession] = relationship(back_populates="responses")


class Roadmap(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "roadmaps"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    target_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    available_hours_per_week: Mapped[int] = mapped_column(Integer, default=8, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="active", nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    tasks: Mapped[list[RoadmapTask]] = relationship(
        back_populates="roadmap", cascade="all, delete-orphan", order_by="RoadmapTask.priority_rank"
    )


class RoadmapTask(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "roadmap_tasks"

    roadmap_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("roadmaps.id", ondelete="CASCADE"), index=True, nullable=False
    )
    skill_or_objective: Mapped[str] = mapped_column(String(200), nullable=False)
    priority: Mapped[str] = mapped_column(String(32), default="high", nullable=False)
    priority_rank: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False)
    estimated_effort_hours: Mapped[int] = mapped_column(Integer, default=6, nullable=False)
    prerequisites: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
    suggested_resources: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
    practical_exercise: Mapped[str] = mapped_column(Text, nullable=False)
    completion_criteria: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default=RoadmapTaskStatus.TODO.value, nullable=False)

    roadmap: Mapped[Roadmap] = relationship(back_populates="tasks")


class Application(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "applications"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="SET NULL"), index=True, nullable=True
    )
    company: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(200), nullable=False)
    job_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default=ApplicationStatus.SAVED.value, nullable=False)
    status_history: Mapped[list[dict[str, Any]]] = mapped_column(JSONType, default=list, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Comparison(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "comparisons"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    resume_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True
    )
    career_project_ids: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
    ranking_results: Mapped[list[dict[str, Any]]] = mapped_column(JSONType, default=list, nullable=False)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)


class ExportRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "export_records"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    export_format: Mapped[str] = mapped_column(String(16), default=ExportFormat.DOCX.value, nullable=False)
    output_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    included_claim_ids: Mapped[list[str]] = mapped_column(JSONType, default=list, nullable=False)
