from __future__ import annotations

import io
import re
import zipfile
from dataclasses import dataclass, field
from typing import Any

from docx import Document as DocxDocument
from pypdf import PdfReader

from app.core.constants import ALLOWED_MIME_TYPES, PARSER_VERSION, ParsingStatus
from app.core.exceptions import DocumentParseError

SECTION_HEADING_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("summary", re.compile(r"^(professional\s+)?(summary|profile|objective|about(\s+me)?)$", re.I)),
    (
        "experience",
        re.compile(r"^(work\s+|professional\s+)?(experience|employment(\s+history)?|career\s+history)$", re.I),
    ),
    ("projects", re.compile(r"^(selected\s+|key\s+|personal\s+|academic\s+)?projects?$", re.I)),
    ("skills", re.compile(r"^(technical\s+|core\s+)?(skills|competencies|technologies|tech\s+stack)$", re.I)),
    ("education", re.compile(r"^education(\s+&\s+certifications)?$", re.I)),
    ("certifications", re.compile(r"^(certifications?|licenses?|credentials?)$", re.I)),
    ("publications", re.compile(r"^(publications?|research|patents?)$", re.I)),
    ("awards", re.compile(r"^(awards?|honors?|achievements?)$", re.I)),
]

DATE_RANGE_RE = re.compile(
    r"\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4})\s*[-–—to]+\s*"
    r"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}|\d{4}|Present|Current)\b",
    re.I,
)
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}")


@dataclass
class ParsedSegment:
    section: str
    text: str
    page_number: int
    start_offset: int
    end_offset: int


@dataclass
class ParsedDocument:
    text: str
    page_count: int
    status: ParsingStatus
    segments: list[ParsedSegment] = field(default_factory=list)
    sections_found: list[str] = field(default_factory=list)
    structured_profile: dict[str, Any] = field(default_factory=dict)
    ats_report: dict[str, Any] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)


def detect_mime_from_signature(data: bytes, filename: str) -> str:
    """Validate actual file signature (magic bytes) rather than trusting file extension alone."""
    if not data:
        raise DocumentParseError("Uploaded file is empty.")

    # PDF magic bytes: %PDF-
    if data[:5] == b"%PDF-":
        return "application/pdf"

    # DOCX is a ZIP archive containing word/document.xml
    if data[:4] == b"PK\x03\x04":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                names = set(zf.namelist())
                if "word/document.xml" in names:
                    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        except zipfile.BadZipFile as exc:
            raise DocumentParseError("Malformed ZIP/DOCX archive.") from exc
        raise DocumentParseError("ZIP archive is not a valid DOCX document.")

    # Plain text: reject binary/NUL bytes and require decodable UTF-8
    if b"\x00" in data[:4096]:
        raise DocumentParseError("Unsupported binary file format. Allowed formats: PDF, DOCX, TXT.")

    lower_name = filename.lower()
    if lower_name.endswith(".pdf") or lower_name.endswith(".docx"):
        raise DocumentParseError(f"File extension ({lower_name}) does not match its actual content signature.")

    try:
        data.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise DocumentParseError("Text file must be valid UTF-8.") from exc

    return "text/plain"


def validate_upload(data: bytes, filename: str, max_bytes: int) -> tuple[str, str]:
    """Validate upload size and file signature. Returns (mime_type, extension)."""
    if len(data) > max_bytes:
        raise DocumentParseError(
            f"File exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.",
            status_code=413,
            error_code="file_too_large",
        )
    mime_type = detect_mime_from_signature(data, filename)
    ext = ALLOWED_MIME_TYPES.get(mime_type)
    if not ext:
        raise DocumentParseError(f"Unsupported MIME type: {mime_type}")
    return mime_type, ext


def _match_section_heading(line: str) -> str | None:
    cleaned = line.strip().strip(":").strip("-_•*# ")
    if not cleaned or len(cleaned) > 60:
        return None
    for section_name, pattern in SECTION_HEADING_PATTERNS:
        if pattern.match(cleaned):
            return section_name
    return None


def _extract_segments(pages: list[tuple[int, str]]) -> tuple[str, list[ParsedSegment], list[str]]:
    """Combine pages while preserving exact character offsets and section headings."""
    full_parts: list[str] = []
    segments: list[ParsedSegment] = []
    sections_found: list[str] = []
    current_section = "header"
    cursor = 0

    for page_num, page_text in pages:
        normalized_page = page_text.replace("\r\n", "\n").replace("\r", "\n")
        if full_parts:
            full_parts.append("\n")
            cursor += 1
        full_parts.append(normalized_page)

        lines = normalized_page.split("\n")
        line_offset = cursor
        for raw_line in lines:
            stripped = raw_line.strip()
            heading = _match_section_heading(stripped)
            if heading:
                current_section = heading
                if heading not in sections_found:
                    sections_found.append(heading)
            elif stripped:
                start_idx = line_offset + raw_line.find(stripped)
                end_idx = start_idx + len(stripped)
                segments.append(
                    ParsedSegment(
                        section=current_section,
                        text=stripped,
                        page_number=page_num,
                        start_offset=start_idx,
                        end_offset=end_idx,
                    )
                )
            line_offset += len(raw_line) + 1
        cursor += len(normalized_page)

    return "".join(full_parts), segments, sections_found


def build_ats_parse_report(
    full_text: str,
    sections_found: list[str],
    page_count: int,
    mime_type: str,
    table_count: int = 0,
) -> dict[str, Any]:
    """Simulate ATS extraction and report concrete parser observations."""
    issues: list[dict[str, str]] = []
    warnings: list[str] = []

    has_email = bool(EMAIL_RE.search(full_text))
    has_phone = bool(PHONE_RE.search(full_text))
    date_ranges = DATE_RANGE_RE.findall(full_text)

    if not has_email:
        issues.append(
            {"code": "missing_email", "severity": "medium", "message": "No email address detected in extracted text."}
        )
    if not has_phone:
        issues.append(
            {"code": "missing_phone", "severity": "low", "message": "No phone number detected in extracted text."}
        )

    for required_sec in ("experience", "skills", "education"):
        if required_sec not in sections_found:
            issues.append(
                {
                    "code": f"missing_section_{required_sec}",
                    "severity": "high" if required_sec == "experience" else "medium",
                    "message": f"Standard '{required_sec.title()}' section heading was not clearly detected.",
                }
            )

    if not date_ranges:
        issues.append(
            {
                "code": "missing_dates",
                "severity": "medium",
                "message": "No standard employment or education date ranges (e.g., Jan 2022 - Present) were detected.",
            }
        )

    if table_count > 0:
        warnings.append(
            f"Document contains {table_count} table(s); some commercial ATS parsers flatten or scramble table cells."
        )

    # Heuristic for multi-column PDF layouts (many short lines or excessive spaces between columns)
    lines = [ln for ln in full_text.splitlines() if ln.strip()]
    wide_gap_lines = sum(1 for ln in lines if "    " in ln.strip())
    if wide_gap_lines >= 5:
        warnings.append(
            "Multiple lines contain wide internal spacing, suggesting a multi-column layout that may interleave text."
        )

    if page_count > 3:
        warnings.append(f"Document spans {page_count} pages; consider tightening length if applying to industry roles.")

    score = 100
    for issue in issues:
        if issue["severity"] == "high":
            score -= 20
        elif issue["severity"] == "medium":
            score -= 10
        else:
            score -= 5
    score -= min(20, len(warnings) * 5)
    score = max(0, score)

    return {
        "parser_version": PARSER_VERSION,
        "mime_type": mime_type,
        "page_count": page_count,
        "word_count": len(full_text.split()),
        "sections_detected": sections_found,
        "contact_fields": {"email_detected": has_email, "phone_detected": has_phone},
        "date_ranges_detected": len(date_ranges),
        "table_count": table_count,
        "parseability_score": score,
        "issues": issues,
        "warnings": warnings,
        "disclaimer": "Reports NextRole parser observations rather than guaranteeing behavior of every commercial ATS.",
    }


def parse_document_bytes(data: bytes, mime_type: str) -> ParsedDocument:
    """Parse PDF, DOCX, or TXT bytes into normalized text, offsets, sections, and ATS report."""
    pages: list[tuple[int, str]] = []
    table_count = 0

    if mime_type == "application/pdf":
        try:
            reader = PdfReader(io.BytesIO(data))
        except Exception as exc:
            raise DocumentParseError(f"Failed to read PDF: {exc}") from exc

        if reader.is_encrypted:
            raise DocumentParseError(
                "Encrypted or password-protected PDFs are not supported. Please unlock and re-upload."
            )

        for idx, page in enumerate(reader.pages, start=1):
            text = page.extract_text() or ""
            pages.append((idx, text))

        full_text, segments, sections_found = _extract_segments(pages)
        # Detect scanned / image-based PDFs
        if len(full_text.strip()) < 30:
            return ParsedDocument(
                text=full_text.strip(),
                page_count=len(pages),
                status=ParsingStatus.NEEDS_OCR,
                segments=[],
                sections_found=[],
                structured_profile={"sections": {}},
                ats_report={
                    "parser_version": PARSER_VERSION,
                    "parseability_score": 0,
                    "issues": [
                        {
                            "code": "scanned_pdf_no_text",
                            "severity": "high",
                            "message": "PDF appears to be scanned or image-based with little selectable text. OCR is required.",
                        }
                    ],
                    "warnings": [],
                },
                metadata={"needs_ocr": True, "page_count": len(pages)},
            )

    elif mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        try:
            doc = DocxDocument(io.BytesIO(data))
        except Exception as exc:
            raise DocumentParseError(f"Failed to read DOCX: {exc}") from exc

        table_count = len(doc.tables)
        lines: list[str] = [p.text for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if row_cells:
                    lines.append(" | ".join(row_cells))
        pages = [(1, "\n".join(lines))]
        full_text, segments, sections_found = _extract_segments(pages)

    elif mime_type == "text/plain":
        decoded = data.decode("utf-8")
        pages = [(1, decoded)]
        full_text, segments, sections_found = _extract_segments(pages)
    else:
        raise DocumentParseError(f"Unsupported MIME type: {mime_type}")

    if not full_text.strip():
        raise DocumentParseError("Document contains no extractable text.")

    grouped_sections: dict[str, list[str]] = {}
    for seg in segments:
        grouped_sections.setdefault(seg.section, []).append(seg.text)

    ats_report = build_ats_parse_report(
        full_text=full_text,
        sections_found=sections_found,
        page_count=max(1, len(pages)),
        mime_type=mime_type,
        table_count=table_count,
    )

    return ParsedDocument(
        text=full_text,
        page_count=max(1, len(pages)),
        status=ParsingStatus.COMPLETED,
        segments=segments,
        sections_found=sections_found,
        structured_profile={
            "sections": grouped_sections,
            "segment_count": len(segments),
            "sections_found": sections_found,
        },
        ats_report=ats_report,
        metadata={
            "parser_version": PARSER_VERSION,
            "page_count": max(1, len(pages)),
            "table_count": table_count,
            "needs_ocr": False,
        },
    )
