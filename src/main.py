"""
ONECLARO Shadow Layer — FastAPI async boilerplate.
ATRA-37
"""
from fastapi import FastAPI

app = FastAPI(
    title="ONECLARO Shadow Layer",
    version="0.1.0",
    description="Orchestration layer for Claro business needs (Sales, Support, Finance)",
)


@app.get("/health")
async def health() -> dict:
    """Liveness / readiness probe for the Shadow Layer."""
    return {
        "status": "ok",
        "service": "oneclaro-shadow-layer",
    }
