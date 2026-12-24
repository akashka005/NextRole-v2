from __future__ import annotations

from fastapi import Depends, Header, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, RateLimitError
from app.core.security import rate_limiter
from app.db.models.workspace import Workspace
from app.db.session import get_db
from app.services.workspace_service import WorkspaceService


def _extract_bearer_token(authorization: str | None, x_workspace_token: str | None) -> str:
    if authorization:
        parts = authorization.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    if x_workspace_token and x_workspace_token.strip():
        return x_workspace_token.strip()
    raise AuthenticationError("Missing workspace bearer credential.")


async def get_current_workspace(
    request: Request,
    authorization: str | None = Header(default=None),
    x_workspace_token: str | None = Header(default=None, alias="X-Workspace-Token"),
    db: AsyncSession = Depends(get_db),
) -> Workspace:
    raw_token = _extract_bearer_token(authorization, x_workspace_token)
    ws = await WorkspaceService(db).authenticate(raw_token)

    settings = get_settings()
    rate_limiter.max_requests = settings.rate_limit_requests_per_minute
    allowed, _ = rate_limiter.check(f"ws:{ws.id}")
    if not allowed:
        raise RateLimitError("Workspace rate limit exceeded. Please retry shortly.")

    request.state.workspace_id = str(ws.id)
    return ws
