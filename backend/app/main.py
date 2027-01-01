"""Flowkestra v2 FastAPI application entrypoint (Fase 1)."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import (
    auth,
    governance,
    health,
    knowledge,
    members,
    notifications,
    rules,
    sops,
    workspaces,
)
from app.config import get_settings
from app.db.session import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="Flowkestra v2 API",
        version="0.1.0",
        description="Fase 1 Foundation: Auth, Workspaces, Knowledge Vault/RAG, Memory Governance, Rules, SOPs, Governance & Notifications.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    for router in (
        health.router,
        auth.router,
        workspaces.router,
        members.router,
        rules.router,
        sops.router,
        knowledge.router,
        governance.router,
        notifications.router,
    ):
        app.include_router(router, prefix="/api/v1")
    return app


app = create_app()
