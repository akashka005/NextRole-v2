from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.endpoints import (
    applications,
    career_packs,
    career_projects,
    comparisons,
    documents,
    evidence,
    exports,
    interviews,
    roadmaps,
    workspaces,
)

api_router = APIRouter()
api_router.include_router(workspaces.router)
api_router.include_router(documents.router)
api_router.include_router(career_projects.router)
api_router.include_router(career_packs.router)
api_router.include_router(evidence.router)
api_router.include_router(interviews.router)
api_router.include_router(roadmaps.router)
api_router.include_router(applications.router)
api_router.include_router(comparisons.router)
api_router.include_router(exports.router)
