from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_workspace
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.schemas.api import ExportCreateRequest, ExportRecordResponse
from app.services.export_service import ExportService

router = APIRouter(tags=["exports"])

CONTENT_TYPES = {
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pdf": "application/pdf",
}


@router.post(
    "/career-projects/{project_id}/exports",
    response_model=ExportRecordResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_export(
    project_id: uuid.UUID,
    body: ExportCreateRequest | None = None,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ExportRecordResponse:
    req = body or ExportCreateRequest()
    record = await ExportService(db).create_export(
        workspace_id=workspace.id,
        project_id=project_id,
        export_format=req.export_format,
        include_verified_unreviewed=req.include_verified_unreviewed,
    )
    return ExportRecordResponse.model_validate(record)


@router.get("/exports/{export_id}", response_model=ExportRecordResponse)
async def get_export_metadata(
    export_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> ExportRecordResponse:
    record = await ExportService(db).get_export(workspace.id, export_id)
    return ExportRecordResponse.model_validate(record)


@router.get("/exports/{export_id}/download")
async def download_export(
    export_id: uuid.UUID,
    workspace: Workspace = Depends(get_current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Response:
    record, data = await ExportService(db).read_export_bytes(workspace.id, export_id)
    media_type = CONTENT_TYPES.get(record.export_format, "application/octet-stream")
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{record.filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )
