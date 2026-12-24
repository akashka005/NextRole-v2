from __future__ import annotations

from typing import Any

from arq import create_pool, cron
from arq.connections import ArqRedis, RedisSettings

from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger
from app.workers.tasks import purge_expired_workspaces_task, run_career_pack_task

logger = get_logger(__name__)


def get_redis_settings() -> RedisSettings:
    return RedisSettings.from_dsn(get_settings().redis_url)


async def enqueue_career_pack_job(project_id: str, force_restart: bool = False) -> str | None:
    """Attempt to enqueue onto Redis/arq. Returns job ID or None if Redis is unreachable."""
    pool: ArqRedis | None = None
    try:
        pool = await create_pool(get_redis_settings())
        job = await pool.enqueue_job(
            "run_career_pack_task",
            project_id,
            force_restart,
            _job_id=f"career_pack:{project_id}" if not force_restart else None,
        )
        return job.job_id if job else f"career_pack:{project_id}"
    except Exception as exc:
        logger.warning("redis_enqueue_unavailable_falling_back", error=str(exc))
        return None
    finally:
        if pool is not None:
            await pool.aclose()


async def startup(ctx: dict[str, Any]) -> None:
    configure_logging()
    logger.info("arq_worker_started")


async def shutdown(ctx: dict[str, Any]) -> None:
    logger.info("arq_worker_stopped")


class WorkerSettings:
    functions = [run_career_pack_task, purge_expired_workspaces_task]
    cron_jobs = [
        cron(purge_expired_workspaces_task, hour=3, minute=0),
    ]
    redis_settings = get_redis_settings()
    on_startup = startup
    on_shutdown = shutdown
    max_jobs = 8
    job_timeout = 300
