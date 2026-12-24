from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.constants import (
    PARSER_VERSION,
    DocumentType,
    ParsingStatus,
    WorkflowState,
)
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.db.types import JSONType


class Workspace(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "workspaces"

    credential_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    retention_days: Mapped[int] = mapped_column(Integer, default=90, nullable=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    documents: Mapped[list[Document]] = relationship(back_populates="workspace", cascade="all, delete-orphan")
    career_projects: Mapped[list[CareerProject]] = relationship(
        back_populates="workspace", cascade="all, delete-orphan"
    )


class Document(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "documents"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    document_type: Mapped[str] = mapped_column(String(32), default=DocumentType.RESUME.value, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    parsing_status: Mapped[str] = mapped_column(String(32), default=ParsingStatus.PENDING.value, nullable=False)
    parser_version: Mapped[str] = mapped_column(String(32), default=PARSER_VERSION, nullable=False)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    redacted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    page_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    parse_metadata: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    ats_report: Mapped[dict[str, Any] | None] = mapped_column(JSONType, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    workspace: Mapped[Workspace] = relationship(back_populates="documents")
    resume_profile: Mapped[ResumeProfile | None] = relationship(
        back_populates="document", uselist=False, cascade="all, delete-orphan"
    )

    __table_args__ = (Index("ix_documents_workspace_type", "workspace_id", "document_type"),)


class ResumeProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "resume_profiles"

    document_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    structured_profile: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    parser_version: Mapped[str] = mapped_column(String(32), default=PARSER_VERSION, nullable=False)
    extraction_status: Mapped[str] = mapped_column(String(32), default="completed", nullable=False)

    document: Mapped[Document] = relationship(back_populates="resume_profile")


class CareerProject(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "career_projects"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    resume_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True
    )
    jd_document_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("documents.id", ondelete="SET NULL"), nullable=True
    )
    jd_raw_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    workflow_status: Mapped[str] = mapped_column(String(40), default=WorkflowState.CREATED.value, nullable=False)
    current_stage: Mapped[str | None] = mapped_column(String(40), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    error_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    scoring_weights: Mapped[dict[str, float] | None] = mapped_column(JSONType, nullable=True)

    workspace: Mapped[Workspace] = relationship(back_populates="career_projects")
    resume_document: Mapped[Document | None] = relationship(foreign_keys=[resume_document_id])
    jd_document: Mapped[Document | None] = relationship(foreign_keys=[jd_document_id])

    __table_args__ = (Index("ix_career_projects_workspace_status", "workspace_id", "workflow_status"),)
