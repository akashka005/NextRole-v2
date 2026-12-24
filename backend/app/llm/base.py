from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


@dataclass
class TokenUsage:
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0


@dataclass
class LLMResponse:
    content: str
    model: str
    usage: TokenUsage = field(default_factory=TokenUsage)
    correlation_id: str = ""
    raw_json: dict[str, Any] | None = None


class LLMProvider(ABC):
    """Provider-agnostic LLM inference interface."""

    @abstractmethod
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
        """Generate structured JSON validated against the given Pydantic schema."""
