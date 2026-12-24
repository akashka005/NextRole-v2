from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, NotFoundError
from app.core.security import generate_workspace_token, hash_workspace_token
from app.db.base import utcnow
from app.db.models.workspace import Workspace
from app.storage.local import LocalStorage, get_storage


class WorkspaceService:
    def __init__(self, db: AsyncSession, storage: LocalStorage | None = None) -> None:
        self.db = db
        self.storage = storage or get_storage()

    async def create_workspace(
        self,
        *,
        label: str | None = None,
        retention_days: int | None = None,
    ) -> tuple[Workspace, str]:
        settings = get_settings()
        raw_token, token_hash = generate_workspace_token()
        ws = Workspace(
            credential_hash=token_hash,
            label=label,
            retention_days=retention_days or settings.default_retention_days,
            last_activity_at=utcnow(),
        )
        self.db.add(ws)
        await self.db.commit()
        await self.db.refresh(ws)
        return ws, raw_token

    async def authenticate(self, raw_token: str) -> Workspace:
        if not raw_token:
            raise AuthenticationError("Missing workspace credential.")
        token_hash = hash_workspace_token(raw_token)
        stmt = select(Workspace).where(
            Workspace.credential_hash == token_hash,
            Workspace.is_deleted.is_(False),
        )
        ws = (await self.db.execute(stmt)).scalar_one_or_none()
        if ws is None:
            raise AuthenticationError("Invalid or revoked workspace credential.")

        # Enforce inactivity retention window
        expiry = ws.last_activity_at + timedelta(days=ws.retention_days)
        now = utcnow()
        if expiry.tzinfo is None:
            now = now.replace(tzinfo=None)
        if now > expiry:
            await self.delete_workspace(ws.id)
            raise AuthenticationError("Workspace has expired due to inactivity retention policy.")

        ws.last_activity_at = utcnow()
        await self.db.commit()
        return ws

    async def update_retention(self, workspace: Workspace, retention_days: int) -> Workspace:
        workspace.retention_days = retention_days
        workspace.last_activity_at = utcnow()
        await self.db.commit()
        await self.db.refresh(workspace)
        return workspace

    async def delete_workspace(self, workspace_id: uuid.UUID) -> dict[str, int]:
        stmt = select(Workspace).where(Workspace.id == workspace_id)
        ws = (await self.db.execute(stmt)).scalar_one_or_none()
        if ws is None:
            raise NotFoundError("Workspace not found.")

        files_deleted = self.storage.delete_workspace(workspace_id)
        await self.db.delete(ws)
        await self.db.commit()
        return {"files_deleted": files_deleted}

    async def purge_expired_workspaces(self) -> int:
        """Delete workspaces whose last_activity_at exceeds their retention_days."""
        stmt = select(Workspace).where(Workspace.is_deleted.is_(False))
        workspaces = (await self.db.execute(stmt)).scalars().all()
        now = utcnow()
        purged = 0
        for ws in workspaces:
            last_act = ws.last_activity_at
            cmp_now = now.replace(tzinfo=None) if last_act.tzinfo is None else now
            if cmp_now > last_act + timedelta(days=ws.retention_days):
                self.storage.delete_workspace(ws.id)
                await self.db.delete(ws)
                purged += 1
        if purged:
            await self.db.commit()
        return purged
