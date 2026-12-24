from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import time
from collections import defaultdict, deque

from app.core.config import get_settings

WORKSPACE_TOKEN_PREFIX = "nrw_"  # noqa: S105

# Patterns that commonly appear in prompt-injection attempts inside untrusted resumes/JDs
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(previous|system|developer)\s+", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(a|an|the)\s+", re.IGNORECASE),
    re.compile(r"system\s*prompt\s*:", re.IGNORECASE),
    re.compile(r"<\s*/?\s*(system|developer|assistant|tool_call)\s*>", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?(system\s+prompt|api\s+key|secret|instructions)", re.IGNORECASE),
]


def generate_workspace_token() -> tuple[str, str]:
    """Generate a high-entropy workspace bearer credential and its salted HMAC-SHA256 hash.

    Returns (raw_token, token_hash). The raw_token is returned to the user once and never persisted.
    """
    settings = get_settings()
    raw_token = f"{WORKSPACE_TOKEN_PREFIX}{secrets.token_urlsafe(settings.workspace_token_bytes)}"
    return raw_token, hash_workspace_token(raw_token)


def hash_workspace_token(raw_token: str) -> str:
    """Compute a deterministic HMAC-SHA256 hash of a workspace bearer token."""
    settings = get_settings()
    return hmac.new(
        settings.token_hash_secret.encode("utf-8"),
        raw_token.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_workspace_token(raw_token: str, stored_hash: str) -> bool:
    """Constant-time verification of a workspace bearer token against its stored hash."""
    if not raw_token or not stored_hash:
        return False
    candidate = hash_workspace_token(raw_token)
    return hmac.compare_digest(candidate, stored_hash)


def compute_content_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def detect_prompt_injection(text: str) -> list[str]:
    """Return list of matched prompt-injection indicators in untrusted document content."""
    findings: list[str] = []
    for pattern in INJECTION_PATTERNS:
        if pattern.search(text):
            findings.append(pattern.pattern)
    return findings


def delimit_untrusted_content(label: str, content: str) -> str:
    """Wrap untrusted user/document content in explicit XML-style delimiters for LLM prompts."""
    safe_label = re.sub(r"[^A-Za-z0-9_-]", "_", label).upper()
    sanitized = content.replace(f"</UNTRUSTED_{safe_label}>", "[ESCAPED_TAG]")
    return f"<UNTRUSTED_{safe_label}>\n{sanitized}\n</UNTRUSTED_{safe_label}>"


class InMemoryRateLimiter:
    """Sliding-window rate limiter keyed by workspace ID or client IP."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> tuple[bool, int]:
        """Check if request is allowed. Returns (allowed, remaining)."""
        now = time.monotonic()
        bucket = self._buckets[key]
        cutoff = now - self.window_seconds
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            return False, 0
        bucket.append(now)
        return True, max(0, self.max_requests - len(bucket))

    def reset(self) -> None:
        self._buckets.clear()


rate_limiter = InMemoryRateLimiter()
