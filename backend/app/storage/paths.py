from __future__ import annotations

import uuid
from pathlib import Path

from app.core.exceptions import ValidationError


def build_storage_key(workspace_id: uuid.UUID, category: str, extension: str) -> str:
    """Create an opaque, server-generated storage key — never trusts user filenames."""
    clean_ext = extension if extension.startswith(".") else f".{extension}"
    if clean_ext not in {".pdf", ".docx", ".txt"}:
        raise ValidationError(f"Unsupported storage extension: {clean_ext}")
    if category not in {"documents", "exports"}:
        raise ValidationError(f"Unsupported storage category: {category}")
    return f"workspaces/{workspace_id}/{category}/{uuid.uuid4()}{clean_ext}"


def resolve_safe_path(base_dir: Path, storage_key: str) -> Path:
    """Resolve storage_key inside base_dir, rejecting any path traversal attempt."""
    base_resolved = base_dir.resolve()
    target = (base_resolved / storage_key).resolve()
    try:
        target.relative_to(base_resolved)
    except ValueError as exc:
        raise ValidationError("Invalid storage path: path traversal detected") from exc
    return target
