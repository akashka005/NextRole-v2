from __future__ import annotations

from typing import Any


class NextRoleError(Exception):
    """Base domain exception with safe HTTP error metadata."""

    status_code: int = 500
    error_code: str = "internal_error"

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        error_code: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        if status_code is not None:
            self.status_code = status_code
        if error_code is not None:
            self.error_code = error_code
        self.details = details or {}


class AuthenticationError(NextRoleError):
    status_code = 401
    error_code = "authentication_failed"


class AuthorizationError(NextRoleError):
    status_code = 403
    error_code = "forbidden"


class NotFoundError(NextRoleError):
    status_code = 404
    error_code = "not_found"


class ValidationError(NextRoleError):
    status_code = 422
    error_code = "validation_error"


class ConflictError(NextRoleError):
    status_code = 409
    error_code = "conflict"


class RateLimitError(NextRoleError):
    status_code = 429
    error_code = "rate_limit_exceeded"


class DocumentParseError(NextRoleError):
    status_code = 400
    error_code = "document_parse_error"


class ProviderError(NextRoleError):
    status_code = 502
    error_code = "llm_provider_error"


class WorkflowError(NextRoleError):
    status_code = 500
    error_code = "workflow_error"
