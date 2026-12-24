from __future__ import annotations

import re
from dataclasses import dataclass, field

EMAIL_PATTERN = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_PATTERN = re.compile(r"(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}(?!\d)")
URL_PATTERN = re.compile(
    r"\b(?:https?://)?(?:www\.)?(?:linkedin\.com/in/|github\.com/|twitter\.com/|x\.com/)[A-Za-z0-9_./-]+\b",
    re.I,
)
STREET_ADDRESS_PATTERN = re.compile(
    r"\b\d{1,5}\s+[A-Za-z0-9.\s]{2,30}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct)\b\.?",
    re.I,
)


@dataclass
class RedactionResult:
    redacted_text: str
    counts: dict[str, int] = field(default_factory=dict)

    @property
    def total_redactions(self) -> int:
        return sum(self.counts.values())


def redact_direct_pii(text: str) -> RedactionResult:
    """Redact direct contact details before sending document text to an external LLM.

    Note: Redaction reduces PII exposure but is not equivalent to complete anonymization.
    """
    counts: dict[str, int] = {"email": 0, "phone": 0, "profile_url": 0, "street_address": 0}

    def _sub(pattern: re.Pattern[str], placeholder: str, key: str, current: str) -> str:
        new_text, n = pattern.subn(placeholder, current)
        counts[key] += n
        return new_text

    result = text
    result = _sub(EMAIL_PATTERN, "[REDACTED_EMAIL]", "email", result)
    result = _sub(PHONE_PATTERN, "[REDACTED_PHONE]", "phone", result)
    result = _sub(URL_PATTERN, "[REDACTED_PROFILE_URL]", "profile_url", result)
    result = _sub(STREET_ADDRESS_PATTERN, "[REDACTED_ADDRESS]", "street_address", result)

    return RedactionResult(redacted_text=result, counts=counts)
