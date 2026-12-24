from __future__ import annotations

import hashlib
import math
import re
from functools import lru_cache
from typing import Any

from app.core.config import get_settings
from app.core.logging import get_logger

logger = get_logger(__name__)
TOKEN_RE = re.compile(r"[a-z0-9+#.-]+")


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b, strict=True))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(-1.0, min(1.0, dot / (norm_a * norm_b)))


def _hash_embed(text: str, dimensions: int) -> list[float]:
    """Deterministic unit-normalized feature-hashing embedding fallback (unigrams + bigrams)."""
    vec = [0.0] * dimensions
    tokens = TOKEN_RE.findall(text.lower())
    if not tokens:
        return vec

    features = list(tokens)
    features.extend(f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1))

    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % dimensions
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [v / norm for v in vec]
    return vec


class EmbeddingService:
    """Local Sentence Transformers wrapper with deterministic hash-embedding fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._st_model: Any | None = None
        self._load_attempted = False

    @property
    def model_identifier(self) -> str:
        if self.settings.embedding_backend == "hash":
            return f"hash-v1-d{self.settings.embedding_dimensions}"
        return f"{self.settings.embedding_model}@{self.settings.embedding_model_revision}"

    def _get_sentence_transformer(self) -> Any | None:
        if self.settings.embedding_backend == "hash":
            return None
        if not self._load_attempted:
            self._load_attempted = True
            try:
                from sentence_transformers import SentenceTransformer

                self._st_model = SentenceTransformer(
                    self.settings.embedding_model,
                    device=self.settings.embedding_device,
                )
                logger.info(
                    "embedding_model_loaded",
                    model=self.settings.embedding_model,
                    device=self.settings.embedding_device,
                )
            except Exception as exc:
                logger.warning(
                    "embedding_model_fallback_to_hash",
                    reason=str(exc),
                )
                self._st_model = None
        return self._st_model

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        model = self._get_sentence_transformer()
        if model is not None:
            vectors = model.encode(texts, normalize_embeddings=True)
            return [[float(x) for x in row] for row in vectors]
        return [_hash_embed(t, self.settings.embedding_dimensions) for t in texts]

    def embed_text(self, text: str) -> list[float]:
        return self.embed_texts([text])[0]


@lru_cache
def get_embedding_service() -> EmbeddingService:
    return EmbeddingService()
