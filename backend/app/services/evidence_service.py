from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from typing import Any

from app.core.constants import EvidenceType
from app.embeddings.model import get_embedding_service

METRIC_RE = re.compile(r"\b\d+(?:\.\d+)?\s*(?:%|x|ms|s|k|m|b|\+|million|thousand|users|requests)\b", re.I)
ROLE_DATE_RE = re.compile(r"\b(?:19|20)\d{2}\s*[-–—to]+\s*(?:(?:19|20)\d{2}|present|current)\b", re.I)
ACTION_VERB_RE = re.compile(
    r"^(?:built|developed|designed|implemented|created|led|migrated|optimized|reduced|increased|engineered|deployed|maintained|contributed|collaborated|automated|architected)\b",
    re.I,
)
DEGREE_RE = re.compile(
    r"\b(?:b\.?s\.?|m\.?s\.?|ph\.?d\.?|bachelor|master|b\.tech|m\.tech|certified|certification)\b", re.I
)


@dataclass
class ExtractedEvidenceItem:
    evidence_type: EvidenceType
    original_text: str
    section: str
    page_number: int
    start_offset: int
    end_offset: int
    extracted_attributes: dict[str, Any]
    confidence: float


def classify_evidence_type(section: str, text: str) -> EvidenceType:
    sec = section.lower()
    if sec in {"skills"}:
        return EvidenceType.SKILL
    if sec in {"education", "certifications"} or DEGREE_RE.search(text):
        return EvidenceType.QUALIFICATION
    if sec in {"projects"}:
        return EvidenceType.PROJECT
    if ROLE_DATE_RE.search(text):
        return EvidenceType.ROLE
    if METRIC_RE.search(text):
        return EvidenceType.METRIC
    if ACTION_VERB_RE.search(text.lstrip("-•* ")):
        return EvidenceType.ACHIEVEMENT
    return EvidenceType.RESPONSIBILITY


def extract_atomic_evidence_from_segments(
    segments: list[dict[str, Any]],
) -> list[ExtractedEvidenceItem]:
    """Convert parsed resume segments into atomic, offset-preserving evidence records."""
    items: list[ExtractedEvidenceItem] = []
    seen_normalized: set[str] = set()

    for seg in segments:
        raw_text = str(seg.get("text", "")).strip()
        if len(raw_text) < 4:
            continue
        section = str(seg.get("section", "general"))
        page_number = int(seg.get("page_number", 1))
        start_offset = int(seg.get("start_offset", 0))
        end_offset = int(seg.get("end_offset", start_offset + len(raw_text)))

        # For skills sections with comma/pipe-separated lists, split into atomic skill items
        if section == "skills" and ("," in raw_text or "|" in raw_text):
            # Strip optional "Languages:" prefix
            prefix_split = raw_text.split(":", 1)
            body = prefix_split[1] if len(prefix_split) == 2 else raw_text
            body_offset = start_offset + (raw_text.find(body) if body in raw_text else 0)
            parts = re.split(r"[,|•]+", body)
            cursor = body_offset
            for part in parts:
                token = part.strip()
                if len(token) < 2:
                    cursor += len(part) + 1
                    continue
                norm = token.lower()
                if norm not in seen_normalized:
                    seen_normalized.add(norm)
                    idx = raw_text.find(token)
                    s_off = start_offset + idx if idx >= 0 else cursor
                    items.append(
                        ExtractedEvidenceItem(
                            evidence_type=EvidenceType.SKILL,
                            original_text=token,
                            section=section,
                            page_number=page_number,
                            start_offset=s_off,
                            end_offset=s_off + len(token),
                            extracted_attributes={"normalized": norm, "source_line": raw_text},
                            confidence=0.95,
                        )
                    )
                cursor += len(part) + 1
            continue

        cleaned = raw_text.lstrip("-•*· ").strip()
        norm_key = cleaned.lower()
        if not cleaned or norm_key in seen_normalized:
            continue
        seen_normalized.add(norm_key)

        ev_type = classify_evidence_type(section, cleaned)
        metrics_found = METRIC_RE.findall(cleaned)
        items.append(
            ExtractedEvidenceItem(
                evidence_type=ev_type,
                original_text=cleaned,
                section=section,
                page_number=page_number,
                start_offset=start_offset,
                end_offset=end_offset,
                extracted_attributes={
                    "has_metrics": bool(metrics_found),
                    "metrics": metrics_found,
                },
                confidence=0.90 if section != "header" else 0.70,
            )
        )

    return items


def embed_evidence_texts(texts: list[str]) -> tuple[list[list[float]], str]:
    svc = get_embedding_service()
    return svc.embed_texts(texts), svc.model_identifier


def make_evidence_summary_dicts(evidence_rows: list[Any]) -> list[dict[str, Any]]:
    return [
        {
            "id": str(ev.id) if isinstance(ev.id, uuid.UUID) else str(ev.id),
            "evidence_type": ev.evidence_type,
            "section": ev.section,
            "original_text": ev.original_text,
            "page_number": ev.page_number,
            "start_offset": ev.start_offset,
            "end_offset": ev.end_offset,
        }
        for ev in evidence_rows
    ]
