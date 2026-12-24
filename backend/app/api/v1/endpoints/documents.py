from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.core.constants import DocumentType
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.schemas.api import DocumentResponse, DocumentStatusResponse
from app.services.document_service import DocumentService

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    document_type: DocumentType = Form(default=DocumentType.RESUME),
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> DocumentResponse:
    data = await file.read()
    doc = await DocumentService(db).upload_and_parse(
        workspace_id=workspace.id,
        filename=file.filename or "upload.txt",
        data=data,
        document_type=document_type,
    )
    return DocumentResponse.model_validate(doc)


@router.get("", response_model=list[DocumentResponse])
async def list_documents(
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> list[DocumentResponse]:
    docs = await DocumentService(db).list_documents(workspace.id)
    return [DocumentResponse.model_validate(d) for d in docs]


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(
    document_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> DocumentResponse:
    doc = await DocumentService(db).get_document(workspace.id, document_id)
    return DocumentResponse.model_validate(doc)


@router.get("/{document_id}/status", response_model=DocumentStatusResponse)
async def get_document_status(
    document_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> DocumentStatusResponse:
    doc = await DocumentService(db).get_document(workspace.id, document_id)
    return DocumentStatusResponse(
        id=doc.id,
        parsing_status=doc.parsing_status,
        page_count=doc.page_count,
        error_message=doc.error_message,
        ats_report=doc.ats_report,
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> None:
    await DocumentService(db).delete_document(workspace.id, document_id)
