"""Initial NextRole v2 schema with pgvector extension.

Revision ID: 20261224_0001
Revises:
Create Date: 2026-12-24
"""
from __future__ import annotations

from alembic import op
from sqlalchemy import text

from app.db.base import Base
import app.db.models  # noqa: F401

revision = "20261224_0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        bind.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
