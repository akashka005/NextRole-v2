from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.core.exceptions import NotFoundError
from app.db.models.evidence import ClaimEvidence, Evidence, GeneratedClaim
from app.db.models.workspace import CareerProject, Workspace
from app.db.session import get_db
from app.schemas.api import (
    ClaimPatchRequest,
    ClaimResponse,
    EvidenceResponse,
    ReviewCreateRequest,
    ReviewDecisionResponse,
)
from app.services.review_service import ReviewService

router = APIRouter(prefix="/career-projects", tags=["evidence-and-reviews"])


async def _ensure_project(db: AsyncSession, workspace_id: uuid.UUID, project_id: uuid.UUID) -> CareerProject:
    proj = (
        await db.execute(
            select(CareerProject).where(
                CareerProject.id == project_id,
                CareerProject.workspace_id == workspace_id,
            )
        )
    ).scalar_one_or_none()
    if proj is None:
        raise NotFoundError("Career project not found.")
    return proj


async def _serialize_claim(db: AsyncSession, claim: GeneratedClaim) -> ClaimResponse:
    links = (
        (await db.execute(select(ClaimEvidence).where(ClaimEvidence.generated_claim_id == claim.id))).scalars().all()
    )
    return ClaimResponse(
        id=claim.id,
        career_project_id=claim.career_project_id,
        claim_type=claim.claim_type,
        section=claim.section,
        original_text=claim.original_text,
        generated_text=claim.generated_text,
        user_edited_text=claim.user_edited_text,
        transformation_description=claim.transformation_description,
        verification_state=claim.verification_state,
        verification_details=claim.verification_details,
        source_evidence_ids=[ln.evidence_id for ln in links],
    )


@router.get("/{project_id}/evidence", response_model=list[EvidenceResponse])
async def list_evidence(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[EvidenceResponse]:
    await _ensure_project(db, workspace.id, project_id)
    rows = (
        (
            await db.execute(
                select(Evidence)
                .where(
                    Evidence.career_project_id == project_id,
                    Evidence.workspace_id == workspace.id,
                )
                .order_by(Evidence.page_number.asc(), Evidence.start_offset.asc())
            )
        )
        .scalars()
        .all()
    )
    return [EvidenceResponse.model_validate(e) for e in rows]


@router.get("/{project_id}/evidence/{evidence_id}", response_model=EvidenceResponse)
async def get_evidence_item(
    project_id: uuid.UUID,
    evidence_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> EvidenceResponse:
    await _ensure_project(db, workspace.id, project_id)
    ev = (
        await db.execute(
            select(Evidence).where(
                Evidence.id == evidence_id,
                Evidence.career_project_id == project_id,
                Evidence.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if ev is None:
        raise NotFoundError("Evidence record not found.")
    return EvidenceResponse.model_validate(ev)


@router.get("/{project_id}/claims", response_model=list[ClaimResponse])
async def list_claims(
    project_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[ClaimResponse]:
    await _ensure_project(db, workspace.id, project_id)
    claims = (
        (
            await db.execute(
                select(GeneratedClaim)
                .where(
                    GeneratedClaim.career_project_id == project_id,
                    GeneratedClaim.workspace_id == workspace.id,
                )
                .order_by(GeneratedClaim.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    return [await _serialize_claim(db, c) for c in claims]


@router.get("/{project_id}/claims/{claim_id}", response_model=ClaimResponse)
async def get_claim(
    project_id: uuid.UUID,
    claim_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ClaimResponse:
    await _ensure_project(db, workspace.id, project_id)
    claim = (
        await db.execute(
            select(GeneratedClaim).where(
                GeneratedClaim.id == claim_id,
                GeneratedClaim.career_project_id == project_id,
                GeneratedClaim.workspace_id == workspace.id,
            )
        )
    ).scalar_one_or_none()
    if claim is None:
        raise NotFoundError("Generated claim not found.")
    return await _serialize_claim(db, claim)


@router.post(
    "/{project_id}/reviews",
    response_model=ReviewDecisionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_review_decision(
    project_id: uuid.UUID,
    body: ReviewCreateRequest,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ReviewDecisionResponse:
    _, decision = await ReviewService(db).record_decision(
        workspace_id=workspace.id,
        project_id=project_id,
        claim_id=body.claim_id,
        action=body.action,
        user_edited_text=body.user_edited_text,
        notes=body.notes,
    )
    return ReviewDecisionResponse.model_validate(decision)


@router.patch("/{project_id}/claims/{claim_id}", response_model=ClaimResponse)
async def patch_claim_review(
    project_id: uuid.UUID,
    claim_id: uuid.UUID,
    body: ClaimPatchRequest,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ClaimResponse:
    claim, _ = await ReviewService(db).record_decision(
        workspace_id=workspace.id,
        project_id=project_id,
        claim_id=claim_id,
        action=body.action,
        user_edited_text=body.user_edited_text,
        notes=body.notes,
    )
    return await _serialize_claim(db, claim)
