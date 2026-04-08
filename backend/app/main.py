from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import create_tables
from app.routers import health, students, canvas, bulk, auth, documents
from app.services.auth import get_current_user

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Runs once at startup before accepting requests.
    Creates all DB tables if they do not exist.
    In production, Alembic migrations run here instead.
    """
    create_tables()
    print(f"  ✓ Database tables ready ({settings.database_url})")
    print(f" ✓ Environment: {settings.app_env}")
    yield
    # Shutdown logic goes here (close connections, flush queues, etc.)


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Backend for KnowYourClass — Canvas student performance summarization.",
    lifespan=lifespan,
)

# CORS — locked down in production to your iOS app's bundle ID / API gateway
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"] if settings.app_env == "development" else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Public routes — no auth required
app.include_router(health.router)
app.include_router(auth.router)

# Protected routes — every endpoint requires a valid Bearer token
_auth = [Depends(get_current_user)]
app.include_router(students.router, dependencies=_auth)
app.include_router(canvas.router,   dependencies=_auth)
app.include_router(bulk.router,     dependencies=_auth)
app.include_router(documents.router, dependencies=_auth)
