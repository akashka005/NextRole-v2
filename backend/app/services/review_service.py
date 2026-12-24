from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import ClaimVerificationState, ReviewAction
from app.core.exceptions import NotFoundError, ValidationError
from app.db.models.evidence import GeneratedClaim, ReviewDecision


class ReviewService:
    """Manages the Resume Truthfulness Ledger and user accept/edit/reject decisions."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def record_decision(
        self,
        *,
        workspace_id: uuid.UUID,
        project_id: uuid.UUID,
        claim_id: uuid.UUID,
        action: ReviewAction,
        user_edited_text: str | None = None,
        notes: str | None = None,
    ) -> tuple[GeneratedClaim, ReviewDecision]:
        stmt = select(GeneratedClaim).where(
            GeneratedClaim.id == claim_id,
            GeneratedClaim.career_project_id == project_id,
            GeneratedClaim.workspace_id == workspace_id,
        )
        claim = (await self.db.execute(stmt)).scalar_one_or_none()
        if claim is None:
            raise NotFoundError("Generated claim not found in this career project.")

        if action == ReviewAction.EDIT:
            if not user_edited_text or not user_edited_text.strip():
                raise ValidationError("user_edited_text is required when action is 'edit'.")
            claim.user_edited_text = user_edited_text.strip()
            # Never silently convert user edits into 'verified' — mark explicitly as user_edited
            claim.verification_state = ClaimVerificationState.USER_EDITED.value
        elif action == ReviewAction.ACCEPT:
            claim.verification_state = ClaimVerificationState.ACCEPTED.value
        elif action == ReviewAction.REJECT:
            claim.verification_state = ClaimVerificationState.REJECTED.value

        decision = ReviewDecision(
            workspace_id=workspace_id,
            career_project_id=project_id,
            generated_claim_id=claim.id,
            decision=action.value,
            original_text=claim.original_text,
            proposed_text=claim.generated_text,
            user_edited_text=claim.user_edited_text if action == ReviewAction.EDIT else None,
            notes=notes,
        )
        self.db.add(decision)
        await self.db.commit()
        await self.db.refresh(claim)
        await self.db.refresh(decision)
        return claim, decision
