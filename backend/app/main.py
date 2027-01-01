"""Flowkestra v2 FastAPI application entrypoint (Fase 1)."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import (
    agents_rooms,
    auth,
    blueprints_discovery,
    creative,
    crm_bookings_chatbots,
    crm_capture,
    crm_core,
    crm_tickets_support,
    documents,
    governance,
    health,
    knowledge,
    marketing,
    members,
    notifications,
    rules,
    saas_admin,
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
    init_db()
    app = FastAPI(
        title="Flowkestra v2 API",
        version="0.5.0",
        description="Fase 1-5: Foundation, Marketing, Creative, CRM, AI Agents & Rooms (Gemini/OpenAI), Platform Super Admin & Encrypted Secret Vault.",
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
        marketing.router,
        creative.router,
        documents.router,
        blueprints_discovery.router,
        crm_core.router,
        crm_capture.router,
        crm_bookings_chatbots.router,
        crm_tickets_support.router,
        agents_rooms.router,
        saas_admin.router,
    ):
        app.include_router(router, prefix="/api/v1")
    return app


app = create_app()
