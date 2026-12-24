from __future__ import annotations

import shutil
import uuid
from pathlib import Path

from app.core.config import get_settings
from app.storage.paths import build_storage_key, resolve_safe_path


class LocalStorage:
    """Workspace-scoped local volume storage using opaque storage keys."""

    def __init__(self, base_dir: Path | None = None) -> None:
        self.base_dir = (base_dir or get_settings().local_storage_path).resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def save_bytes(
        self,
        workspace_id: uuid.UUID,
        category: str,
        extension: str,
        data: bytes,
    ) -> str:
        storage_key = build_storage_key(workspace_id, category, extension)
        target = resolve_safe_path(self.base_dir, storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return storage_key

    def read_bytes(self, storage_key: str) -> bytes:
        target = resolve_safe_path(self.base_dir, storage_key)
        return target.read_bytes()

    def exists(self, storage_key: str) -> bool:
        target = resolve_safe_path(self.base_dir, storage_key)
        return target.is_file()

    def delete_file(self, storage_key: str) -> bool:
        target = resolve_safe_path(self.base_dir, storage_key)
        if target.is_file():
            target.unlink()
            return True
        return False

    def delete_workspace(self, workspace_id: uuid.UUID) -> int:
        """Delete all files and directories owned by a workspace. Returns deleted file count."""
        ws_dir = resolve_safe_path(self.base_dir, f"workspaces/{workspace_id}")
        if not ws_dir.exists():
            return 0
        count = sum(1 for p in ws_dir.rglob("*") if p.is_file())
        shutil.rmtree(ws_dir, ignore_errors=True)
        return count


def get_storage() -> LocalStorage:
    return LocalStorage()
