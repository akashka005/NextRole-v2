from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import Float, ForeignKey, Index, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.constants import (
    ClaimVerificationState,
    EvidenceType,
    MatchCategory,
    RequirementCategory,
    RequirementImportance,
)
from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.db.types import EmbeddingVector, JSONType


class Evidence(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "evidence"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=True
    )
    source_document_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    evidence_type: Mapped[str] = mapped_column(String(32), default=EvidenceType.RESPONSIBILITY.value, nullable=False)
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    section: Mapped[str | None] = mapped_column(String(120), nullable=True)
    page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    start_offset: Mapped[int | None] = mapped_column(Integer, nullable=True)
    end_offset: Mapped[int | None] = mapped_column(Integer, nullable=True)
    extracted_attributes: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    extraction_method: Mapped[str] = mapped_column(String(64), default="hybrid_v2", nullable=False)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingVector(384), nullable=True)
    embedding_model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    confidence: Mapped[float] = mapped_column(Float, default=0.85, nullable=False)
    review_status: Mapped[str] = mapped_column(String(32), default="unreviewed", nullable=False)

    __table_args__ = (Index("ix_evidence_project_type", "career_project_id", "evidence_type"),)


class JobRequirement(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "job_requirements"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    requirement_text: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(32), default=RequirementCategory.SKILL.value, nullable=False)
    importance: Mapped[str] = mapped_column(String(32), default=RequirementImportance.REQUIRED.value, nullable=False)
    normalized_skill: Mapped[str | None] = mapped_column(String(128), index=True, nullable=True)
    source_span: Mapped[dict[str, Any] | None] = mapped_column(JSONType, nullable=True)
    embedding: Mapped[list[float] | None] = mapped_column(EmbeddingVector(384), nullable=True)

    matches: Mapped[list[EvidenceMatch]] = relationship(back_populates="requirement", cascade="all, delete-orphan")


class EvidenceMatch(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "evidence_matches"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    job_requirement_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("job_requirements.id", ondelete="CASCADE"), index=True, nullable=False
    )
    evidence_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("evidence.id", ondelete="SET NULL"), index=True, nullable=True
    )
    match_category: Mapped[str] = mapped_column(String(32), default=MatchCategory.MISSING.value, nullable=False)
    similarity_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    interpretation_confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    review_status: Mapped[str] = mapped_column(String(32), default="unreviewed", nullable=False)

    requirement: Mapped[JobRequirement] = relationship(back_populates="matches")


class CareerOutput(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "career_outputs"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    output_type: Mapped[str] = mapped_column(String(48), nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    validation_status: Mapped[str] = mapped_column(String(32), default="valid", nullable=False)
    model_version: Mapped[str | None] = mapped_column(String(128), nullable=True)
    prompt_version: Mapped[str | None] = mapped_column(String(64), nullable=True)

    claims: Mapped[list[GeneratedClaim]] = relationship(back_populates="output", cascade="all, delete-orphan")

    __table_args__ = (Index("ix_career_outputs_project_type_ver", "career_project_id", "output_type", "version"),)


class GeneratedClaim(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "generated_claims"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    output_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_outputs.id", ondelete="CASCADE"), index=True, nullable=True
    )
    claim_type: Mapped[str] = mapped_column(String(48), default="resume_bullet", nullable=False)
    section: Mapped[str | None] = mapped_column(String(120), nullable=True)
    original_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    generated_text: Mapped[str] = mapped_column(Text, nullable=False)
    user_edited_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    transformation_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_state: Mapped[str] = mapped_column(
        String(32), default=ClaimVerificationState.VERIFIED.value, nullable=False
    )
    verification_details: Mapped[dict[str, Any]] = mapped_column(JSONType, default=dict, nullable=False)
    model_version: Mapped[str | None] = mapped_column(String(128), nullable=True)
    prompt_version: Mapped[str | None] = mapped_column(String(64), nullable=True)

    output: Mapped[CareerOutput | None] = relationship(back_populates="claims")
    evidence_links: Mapped[list[ClaimEvidence]] = relationship(back_populates="claim", cascade="all, delete-orphan")
    reviews: Mapped[list[ReviewDecision]] = relationship(back_populates="claim", cascade="all, delete-orphan")


class ClaimEvidence(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "claim_evidence"

    generated_claim_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("generated_claims.id", ondelete="CASCADE"), index=True, nullable=False
    )
    evidence_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("evidence.id", ondelete="CASCADE"), index=True, nullable=False
    )
    relationship_type: Mapped[str] = mapped_column(String(32), default="supports", nullable=False)
    support_assessment: Mapped[str] = mapped_column(String(32), default="verified", nullable=False)

    claim: Mapped[GeneratedClaim] = relationship(back_populates="evidence_links")


class ReviewDecision(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "review_decisions"

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    career_project_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("career_projects.id", ondelete="CASCADE"), index=True, nullable=False
    )
    generated_claim_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("generated_claims.id", ondelete="CASCADE"), index=True, nullable=False
    )
    decision: Mapped[str] = mapped_column(String(32), nullable=False)
    original_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    proposed_text: Mapped[str] = mapped_column(Text, nullable=False)
    user_edited_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    claim: Mapped[GeneratedClaim] = relationship(back_populates="reviews")
