from __future__ import annotations

import io
import uuid

from docx import Document as DocxDocument
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import CareerOutputType, ClaimVerificationState, ExportFormat
from app.core.exceptions import NotFoundError, ValidationError
from app.db.models.career_tools import ExportRecord
from app.db.models.evidence import CareerOutput, GeneratedClaim
from app.db.models.workspace import CareerProject
from app.storage.local import LocalStorage, get_storage

EXPORTABLE_STATES = {
    ClaimVerificationState.ACCEPTED.value,
    ClaimVerificationState.USER_EDITED.value,
    ClaimVerificationState.VERIFIED.value,
}


def _render_docx(title: str, summary: str, grouped_bullets: dict[str, list[str]]) -> bytes:
    doc = DocxDocument()
    doc.add_heading(title, level=0)
    if summary:
        doc.add_heading("Professional Summary", level=1)
        doc.add_paragraph(summary)
    for section, bullets in grouped_bullets.items():
        doc.add_heading(section.replace("_", " ").title(), level=1)
        for bullet in bullets:
            doc.add_paragraph(bullet, style="List Bullet")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _render_pdf(title: str, summary: str, grouped_bullets: dict[str, list[str]]) -> bytes:
    buf = io.BytesIO()
    pdf = SimpleDocTemplate(buf, pagesize=LETTER, leftMargin=54, rightMargin=54, topMargin=54, bottomMargin=54)
    styles = getSampleStyleSheet()
    story = [Paragraph(title, styles["Title"]), Spacer(1, 12)]
    if summary:
        story.append(Paragraph("Professional Summary", styles["Heading2"]))
        story.append(Paragraph(summary, styles["Normal"]))
        story.append(Spacer(1, 10))
    for section, bullets in grouped_bullets.items():
        story.append(Paragraph(section.replace("_", " ").title(), styles["Heading2"]))
        for bullet in bullets:
            safe = bullet.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            story.append(Paragraph(f"• {safe}", styles["Normal"]))
        story.append(Spacer(1, 8))
    pdf.build(story)
    return buf.getvalue()


class ExportService:
    """Generates DOCX and PDF exports from approved/verified outputs only."""

    def __init__(self, db: AsyncSession, storage: LocalStorage | None = None) -> None:
        self.db = db
        self.storage = storage or get_storage()

    async def create_export(
        self,
        *,
        workspace_id: uuid.UUID,
        project_id: uuid.UUID,
        export_format: ExportFormat,
        include_verified_unreviewed: bool = True,
    ) -> ExportRecord:
        proj = (
            await self.db.execute(
                select(CareerProject).where(
                    CareerProject.id == project_id,
                    CareerProject.workspace_id == workspace_id,
                )
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Career project not found.")

        latest_resume = (
            await self.db.execute(
                select(CareerOutput)
                .where(
                    CareerOutput.career_project_id == project_id,
                    CareerOutput.output_type == CareerOutputType.TAILORED_RESUME.value,
                )
                .order_by(CareerOutput.version.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if latest_resume is None:
            raise ValidationError("No tailored resume output exists yet for this project.")

        claims = list(
            (
                await self.db.execute(
                    select(GeneratedClaim)
                    .where(
                        GeneratedClaim.career_project_id == project_id,
                        GeneratedClaim.workspace_id == workspace_id,
                    )
                    .order_by(GeneratedClaim.created_at.asc())
                )
            )
            .scalars()
            .all()
        )

        allowed_states = (
            EXPORTABLE_STATES
            if include_verified_unreviewed
            else {ClaimVerificationState.ACCEPTED.value, ClaimVerificationState.USER_EDITED.value}
        )

        # Strictly exclude rejected and unsupported claims
        grouped: dict[str, list[str]] = {}
        included_ids: list[str] = []
        for claim in claims:
            if claim.verification_state not in allowed_states:
                continue
            final_text = claim.user_edited_text or claim.generated_text
            sec = claim.section or "experience"
            grouped.setdefault(sec, []).append(final_text)
            included_ids.append(str(claim.id))

        if not included_ids:
            raise ValidationError(
                "No approved or verified claims are available to export. Review or accept claims first."
            )

        summary = str(latest_resume.payload.get("summary", ""))
        title = f"NextRole Tailored Resume — {proj.name}"

        if export_format == ExportFormat.DOCX:
            raw_bytes = _render_docx(title, summary, grouped)
            ext = ".docx"
        else:
            raw_bytes = _render_pdf(title, summary, grouped)
            ext = ".pdf"

        storage_key = self.storage.save_bytes(workspace_id, "exports", ext, raw_bytes)
        safe_filename = f"nextrole-resume-v{latest_resume.version}{ext}"

        record = ExportRecord(
            workspace_id=workspace_id,
            career_project_id=project_id,
            export_format=export_format.value,
            output_version=latest_resume.version,
            filename=safe_filename,
            storage_key=storage_key,
            file_size_bytes=len(raw_bytes),
            included_claim_ids=included_ids,
        )
        self.db.add(record)
        await self.db.commit()
        await self.db.refresh(record)
        return record

    async def get_export(self, workspace_id: uuid.UUID, export_id: uuid.UUID) -> ExportRecord:
        stmt = select(ExportRecord).where(
            ExportRecord.id == export_id,
            ExportRecord.workspace_id == workspace_id,
        )
        record = (await self.db.execute(stmt)).scalar_one_or_none()
        if record is None:
            raise NotFoundError("Export record not found.")
        return record

    async def read_export_bytes(self, workspace_id: uuid.UUID, export_id: uuid.UUID) -> tuple[ExportRecord, bytes]:
        record = await self.get_export(workspace_id, export_id)
        if not self.storage.exists(record.storage_key):
            raise NotFoundError("Export file is no longer present in storage.")
        return record, self.storage.read_bytes(record.storage_key)
