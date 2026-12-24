from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.constants import PARSER_VERSION, DocumentType, ParsingStatus
from app.core.exceptions import NotFoundError
from app.core.security import compute_content_hash
from app.db.models.workspace import Document, ResumeProfile
from app.services.parsing_service import parse_document_bytes, validate_upload
from app.services.redaction_service import redact_direct_pii
from app.storage.local import LocalStorage, get_storage


class DocumentService:
    def __init__(self, db: AsyncSession, storage: LocalStorage | None = None) -> None:
        self.db = db
        self.storage = storage or get_storage()

    async def upload_and_parse(
        self,
        *,
        workspace_id: uuid.UUID,
        filename: str,
        data: bytes,
        document_type: DocumentType = DocumentType.RESUME,
    ) -> Document:
        settings = get_settings()
        mime_type, ext = validate_upload(data, filename, settings.max_upload_size_bytes)
        content_hash = compute_content_hash(data)
        storage_key = self.storage.save_bytes(workspace_id, "documents", ext, data)

        doc = Document(
            workspace_id=workspace_id,
            document_type=document_type.value,
            original_filename=filename[:255],
            mime_type=mime_type,
            file_size_bytes=len(data),
            storage_key=storage_key,
            content_hash=content_hash,
            parsing_status=ParsingStatus.PARSING.value,
            parser_version=PARSER_VERSION,
        )
        self.db.add(doc)
        await self.db.flush()

        try:
            parsed = parse_document_bytes(data, mime_type)
            redaction = redact_direct_pii(parsed.text)
            doc.parsing_status = parsed.status.value
            doc.extracted_text = parsed.text
            doc.redacted_text = redaction.redacted_text
            doc.page_count = parsed.page_count
            doc.parse_metadata = {
                **parsed.metadata,
                "sections_found": parsed.sections_found,
                "redaction_counts": redaction.counts,
                "segments": [
                    {
                        "section": s.section,
                        "text": s.text,
                        "page_number": s.page_number,
                        "start_offset": s.start_offset,
                        "end_offset": s.end_offset,
                    }
                    for s in parsed.segments
                ],
            }
            doc.ats_report = parsed.ats_report

            if document_type == DocumentType.RESUME and parsed.status == ParsingStatus.COMPLETED:
                profile = ResumeProfile(
                    document_id=doc.id,
                    workspace_id=workspace_id,
                    structured_profile=parsed.structured_profile,
                    parser_version=PARSER_VERSION,
                    extraction_status="completed",
                )
                self.db.add(profile)
        except Exception as exc:
            doc.parsing_status = ParsingStatus.FAILED.value
            doc.error_message = str(exc)

        await self.db.commit()
        await self.db.refresh(doc)
        return doc

    async def get_document(self, workspace_id: uuid.UUID, document_id: uuid.UUID) -> Document:
        stmt = select(Document).where(
            Document.id == document_id,
            Document.workspace_id == workspace_id,
        )
        doc = (await self.db.execute(stmt)).scalar_one_or_none()
        if doc is None:
            raise NotFoundError("Document not found.")
        return doc

    async def list_documents(self, workspace_id: uuid.UUID) -> list[Document]:
        stmt = select(Document).where(Document.workspace_id == workspace_id).order_by(Document.created_at.desc())
        return list((await self.db.execute(stmt)).scalars().all())

    async def delete_document(self, workspace_id: uuid.UUID, document_id: uuid.UUID) -> None:
        doc = await self.get_document(workspace_id, document_id)
        self.storage.delete_file(doc.storage_key)
        await self.db.delete(doc)
        await self.db.commit()
