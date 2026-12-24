"""Initialize database schema and pgvector extension."""

from __future__ import annotations

import asyncio

from sqlalchemy import text

import app.db.models  # noqa: F401
from app.db.base import Base
from app.db.session import get_engine


async def init_db() -> None:
    engine = get_engine()
    async with engine.begin() as conn:
        if conn.dialect.name == "postgresql":
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.run_sync(Base.metadata.create_all)
    await engine.dispose()
    print("Database initialized successfully.")


if __name__ == "__main__":
    asyncio.run(init_db())
