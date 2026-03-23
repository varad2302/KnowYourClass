from datetime import datetime, timezone

from fastapi import APIRouter

from app.core.config import settings

router = APIRouter(tags=["Meta"])


@router.get("/")
def root():
    """API entry point — lists available route groups."""
    return {
        "app":     settings.app_name,
        "version": settings.app_version,
        "env":     settings.app_env,
        "docs":    "/docs",
        "routes": {
            "health":   "GET /health",
            "students": "GET /students/list",
            "summary":  "GET /students/summary",
        },
    }


@router.get("/health")
def health():
    """
    Liveness probe endpoint.
    Railway, GCP, and AWS call this periodically to confirm the server is alive.
    """
    return {
        "status":    "ok",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
