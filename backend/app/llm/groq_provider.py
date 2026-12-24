from __future__ import annotations

import asyncio
import json
import re
import uuid
from typing import Any, TypeVar

import httpx
from pydantic import BaseModel
from pydantic import ValidationError as PydanticValidationError

from app.core.config import get_settings
from app.core.exceptions import ProviderError
from app.core.logging import get_logger
from app.llm.base import LLMProvider, LLMResponse, TokenUsage

logger = get_logger(__name__)
T = TypeVar("T", bound=BaseModel)

GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"
JSON_FENCE_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL)


def _extract_json_object(raw: str) -> dict[str, Any]:
    text = raw.strip()
    match = JSON_FENCE_RE.search(text)
    if match:
        text = match.group(1)
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]
    parsed: dict[str, Any] = json.loads(text)
    return parsed


class GroqProvider(LLMProvider):
    """Groq API provider with timeouts, bounded retries, and strict Pydantic schema validation."""

    def __init__(self) -> None:
        self.settings = get_settings()

    async def generate_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[T],
        model: str | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
        correlation_id: str = "",
        context_hint: dict[str, Any] | None = None,
    ) -> tuple[T, LLMResponse]:
        if not self.settings.groq_api_key:
            raise ProviderError("GROQ_API_KEY is not configured.")

        req_id = correlation_id or str(uuid.uuid4())
        selected_model = model or self.settings.groq_model
        schema_json = json.dumps(schema.model_json_schema(), indent=2)

        full_system = (
            f"{system_prompt}\n\n"
            "You MUST return ONLY a valid JSON object conforming strictly to this JSON schema:\n"
            f"{schema_json}\n"
            "Do not include markdown commentary outside the JSON object."
        )

        payload = {
            "model": selected_model,
            "temperature": self.settings.llm_temperature if temperature is None else temperature,
            "max_tokens": max_tokens or self.settings.llm_max_tokens,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": full_system},
                {"role": "user", "content": user_prompt},
            ],
        }

        headers = {
            "Authorization": f"Bearer {self.settings.groq_api_key}",
            "Content-Type": "application/json",
            "X-Correlation-ID": req_id,
        }

        last_error: Exception | None = None
        max_attempts = max(self.settings.groq_max_retries + 1, 4)
        fallback_model = self.settings.groq_fast_model

        async with httpx.AsyncClient(timeout=self.settings.groq_timeout_seconds) as client:
            for attempt in range(1, max_attempts + 1):
                try:
                    resp = await client.post(
                        GROQ_CHAT_COMPLETIONS_URL,
                        headers=headers,
                        json=payload,
                    )
                    if resp.status_code == 429:
                        retry_after_hdr = resp.headers.get("retry-after")
                        wait_s = min(float(retry_after_hdr), 15.0) if retry_after_hdr and retry_after_hdr.replace(".", "", 1).isdigit() else min(3.0 * attempt, 12.0)
                        if fallback_model and payload["model"] != fallback_model:
                            logger.warning(
                                "groq_rate_limited_switching_to_fast_model",
                                from_model=payload["model"],
                                to_model=fallback_model,
                                attempt=attempt,
                                correlation_id=req_id,
                            )
                            payload["model"] = fallback_model
                            selected_model = fallback_model
                            wait_s = min(wait_s, 2.0)
                        if attempt < max_attempts:
                            await asyncio.sleep(wait_s)
                            continue
                        raise ProviderError("Transient Groq API status 429", status_code=502)
                    if resp.status_code in {500, 502, 503, 504}:
                        raise ProviderError(
                            f"Transient Groq API status {resp.status_code}",
                            status_code=502,
                        )
                    if resp.status_code >= 400:
                        raise ProviderError(
                            f"Groq API rejected request with status {resp.status_code}",
                            status_code=502,
                        )

                    body = resp.json()
                    content = body["choices"][0]["message"]["content"]
                    usage_raw = body.get("usage", {})
                    usage = TokenUsage(
                        prompt_tokens=int(usage_raw.get("prompt_tokens", 0)),
                        completion_tokens=int(usage_raw.get("completion_tokens", 0)),
                        total_tokens=int(usage_raw.get("total_tokens", 0)),
                    )

                    parsed_dict = _extract_json_object(content)
                    validated = schema.model_validate(parsed_dict)

                    return validated, LLMResponse(
                        content=content,
                        model=selected_model,
                        usage=usage,
                        correlation_id=req_id,
                        raw_json=parsed_dict,
                    )
                except (httpx.TimeoutException, httpx.TransportError, ProviderError) as exc:
                    last_error = exc
                    logger.warning(
                        "groq_request_retry",
                        attempt=attempt,
                        max_attempts=max_attempts,
                        correlation_id=req_id,
                        error=str(exc),
                    )
                    if attempt < max_attempts:
                        await asyncio.sleep(min(2**attempt, 8))
                except (json.JSONDecodeError, PydanticValidationError, KeyError) as exc:
                    last_error = exc
                    logger.warning(
                        "groq_schema_validation_failed",
                        attempt=attempt,
                        correlation_id=req_id,
                        error=str(exc),
                    )
                    if attempt < max_attempts:
                        await asyncio.sleep(0.5)

        raise ProviderError(f"Groq inference failed after {max_attempts} attempts: {last_error}")