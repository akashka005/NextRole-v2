from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_storage_path() -> Path:
    if os.getenv("VERCEL"):
        return Path("/tmp/nextrole_data")  # noqa: S108
    return Path("./data")


def _default_embedding_backend() -> str:
    return "hash" if os.getenv("VERCEL") else "local"


def _default_database_url() -> str:
    for key in ("DATABASE_URL", "POSTGRES_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_PRISMA_URL"):
        val = os.getenv(key)
        if val and val.strip():
            return val.strip()
    if os.getenv("VERCEL"):
        return "sqlite+aiosqlite:////tmp/nextrole.db"
    return "postgresql+asyncpg://nextrole:nextrole@localhost:5432/nextrole"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )
    app_env: str = Field(default="development")
    app_name: str = Field(default="NextRole")
    api_v1_prefix: str = Field(default="/api/v1")
    debug: bool = Field(default=False)
    database_url: str = Field(default_factory=_default_database_url)
    database_echo: bool = Field(default=False)
    redis_url: str = Field(default="redis://localhost:6379/0")
    llm_provider: str = Field(default="groq")
    groq_api_key: str = Field(default="")
    groq_model: str = Field(default="openai/gpt-oss-120b")
    groq_fast_model: str = Field(default="openai/gpt-oss-20b")
    groq_timeout_seconds: int = Field(default=60, ge=5, le=300)
    groq_max_retries: int = Field(default=2, ge=0, le=5)
    llm_temperature: float = Field(default=0.2, ge=0.0, le=1.0)
    llm_max_tokens: int = Field(default=4096, ge=256, le=32768)
    embedding_backend: str = Field(default_factory=_default_embedding_backend)
    embedding_model: str = Field(default="sentence-transformers/all-MiniLM-L6-v2")
    embedding_model_revision: str = Field(default="main")
    embedding_dimensions: int = Field(default=384, ge=64, le=4096)
    embedding_device: str = Field(default="cpu")
    local_storage_path: Path = Field(default_factory=_default_storage_path)
    max_upload_size_mb: int = Field(default=15, ge=1, le=50)
    workspace_token_bytes: int = Field(default=32, ge=24, le=64)
    token_hash_secret: str = Field(default="nextrole-dev-secret-change-in-production")
    default_retention_days: int = Field(default=90, ge=1, le=3650)
    rate_limit_requests_per_minute: int = Field(default=1200, ge=10, le=10000)
    cors_origins: str = Field(default="http://localhost:3000,http://localhost:5173")
    score_weight_skills: float = Field(default=0.40, ge=0.0, le=1.0)
    score_weight_experience: float = Field(default=0.30, ge=0.0, le=1.0)
    score_weight_projects: float = Field(default=0.20, ge=0.0, le=1.0)
    score_weight_keywords: float = Field(default=0.10, ge=0.0, le=1.0)
    workflow_max_stage_retries: int = Field(default=2, ge=0, le=5)
    workflow_stage_timeout_seconds: int = Field(default=90, ge=10, le=600)
    log_level: str = Field(default="INFO")
    log_json: bool = Field(default=True)

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def score_weights(self) -> dict[str, float]:
        total = (
            self.score_weight_skills
            + self.score_weight_experience
            + self.score_weight_projects
            + self.score_weight_keywords
        )
        if total <= 0:
            return {"skills": 0.40, "experience": 0.30, "projects": 0.20, "keywords": 0.10}
        return {
            "skills": self.score_weight_skills / total,
            "experience": self.score_weight_experience / total,
            "projects": self.score_weight_projects / total,
            "keywords": self.score_weight_keywords / total,
        }

    @field_validator("log_level")
    @classmethod
    def validate_log_level(cls, v: str) -> str:
        allowed = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}
        upper = v.upper()
        if upper not in allowed:
            raise ValueError(f"log_level must be one of {allowed}")
        return upper


@lru_cache
def get_settings() -> Settings:
    return Settings()