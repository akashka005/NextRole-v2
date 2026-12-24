from __future__ import annotations

import asyncio
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Generic, TypeVar

from pydantic import BaseModel

from app.core.config import get_settings
from app.core.exceptions import WorkflowError
from app.llm.base import LLMProvider, TokenUsage
from app.llm.factory import get_llm_provider
from app.llm.prompts.registry import PROMPT_VERSION

OutputT = TypeVar("OutputT", bound=BaseModel)


@dataclass
class AgentExecutionResult(Generic[OutputT]):
    agent_name: str
    agent_version: str
    prompt_version: str
    output: OutputT
    model_name: str = "deterministic"
    usage: TokenUsage = field(default_factory=TokenUsage)
    latency_ms: int = 0
    attempt_number: int = 1


class BaseAgent(ABC, Generic[OutputT]):
    """Explicit agent contract: bounded timeout, strict Pydantic output, usage & trace metadata."""

    name: str = "base_agent"
    version: str = "2.0.0"
    prompt_version: str = PROMPT_VERSION
    output_schema: type[OutputT]

    def __init__(self, llm: LLMProvider | None = None) -> None:
        self.llm = llm or get_llm_provider()
        self.settings = get_settings()

    @abstractmethod
    async def _run(self, context: dict[str, Any]) -> tuple[OutputT, str, TokenUsage]:
        """Execute agent logic and return (validated_output, model_name, token_usage)."""

    async def execute(
        self,
        context: dict[str, Any],
        *,
        attempt_number: int = 1,
    ) -> AgentExecutionResult[OutputT]:
        start = time.perf_counter()
        try:
            output, model_name, usage = await asyncio.wait_for(
                self._run(context),
                timeout=self.settings.workflow_stage_timeout_seconds,
            )
        except asyncio.TimeoutError as exc:
            raise WorkflowError(
                f"Agent '{self.name}' timed out after {self.settings.workflow_stage_timeout_seconds}s"
            ) from exc

        elapsed_ms = int((time.perf_counter() - start) * 1000)
        return AgentExecutionResult(
            agent_name=self.name,
            agent_version=self.version,
            prompt_version=self.prompt_version,
            output=output,
            model_name=model_name,
            usage=usage,
            latency_ms=elapsed_ms,
            attempt_number=attempt_number,
        )
