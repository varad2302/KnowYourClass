import logging
from collections import defaultdict
from time import monotonic

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.crud.user import create_user, get_by_email, get_by_username, touch_last_login, update_canvas_credentials
from app.models.user import User
from app.schemas.auth import TokenResponse, UserLogin, UserOut, UserRegister, UserUpdateCanvas
from app.services.auth import (
    create_access_token, create_refresh_token,
    decode_token, get_current_user, verify_password,
)

router = APIRouter(prefix="/auth", tags=["Auth"])
logger = logging.getLogger(__name__)

# ── Brute-force rate limiter (5 attempts / 60s per username) ─────────────────
_attempts: dict[str, list[float]] = defaultdict(list)
_WINDOW   = 60
_MAX      = 5


def _rate_check(key: str) -> None:
    now   = monotonic()
    valid = [t for t in _attempts[key] if now - t < _WINDOW]
    _attempts[key] = valid
    if len(valid) >= _MAX:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Wait {_WINDOW}s.",
        )
    _attempts[key].append(now)


# ── Register ──────────────────────────────────────────────────────────────────

@router.post("/register", response_model=UserOut, status_code=201)
def register(body: UserRegister, db: Session = Depends(get_db)):
    if get_by_username(db, body.username):
        raise HTTPException(400, "Username already taken")
    if get_by_email(db, body.email):
        raise HTTPException(400, "Email already registered")
    user = create_user(db, body.username, body.email, body.password)
    logger.info("Registered new user: %s", user.username)
    return user


# ── Login ─────────────────────────────────────────────────────────────────────

@router.post("/login", response_model=TokenResponse)
def login(body: UserLogin, response: Response, db: Session = Depends(get_db)):
    _rate_check(body.username)

    user = get_by_username(db, body.username)
    # Always run verify_password even on miss — prevents timing attacks
    dummy = "$2b$12$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    ok    = verify_password(body.password, user.hashed_password if user else dummy)

    if not user or not ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid username or password")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account disabled")

    refresh = create_refresh_token(user.id)

    # Refresh token lives in an httpOnly cookie — invisible to JavaScript
    response.set_cookie(
        key      = "refresh_token",
        value    = refresh,
        httponly = True,
        secure   = settings.app_env != "development",  # HTTPS only in prod
        samesite = "lax",
        max_age  = settings.refresh_token_expire_days * 86_400,
        path     = "/auth/refresh",
    )
    # logger.info("Login: %s", user.username)
    touch_last_login(db, user)
    return TokenResponse(
        access_token = create_access_token(user.id),
        expires_in   = settings.access_token_expire_minutes * 60,
    )


# ── Refresh ───────────────────────────────────────────────────────────────────

@router.post("/refresh", response_model=TokenResponse)
def refresh(
    refresh_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if not refresh_token:
        raise HTTPException(401, "No refresh token")
    payload = decode_token(refresh_token)
    if payload.get("type") != "refresh":
        raise HTTPException(401, "Wrong token type")
    user = db.query(User).filter(
        User.id == int(payload["sub"]), User.is_active == True
    ).first()
    if not user:
        raise HTTPException(401, "User not found")
    return TokenResponse(
        access_token = create_access_token(user.id),
        expires_in   = settings.access_token_expire_minutes * 60,
    )

@router.patch("/canvas", response_model=UserOut)
def set_canvas_credentials(
    body:         UserUpdateCanvas,
    current_user: User = Depends(get_current_user),
    db:           Session = Depends(get_db),
):
    """Set or update the Canvas API credentials for the authenticated user."""
    user = update_canvas_credentials(
        db, current_user, body.canvas_base_url, body.canvas_access_token
    )
    return UserOut.from_user(user)


# ── Logout ────────────────────────────────────────────────────────────────────

@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("refresh_token", path="/auth/refresh")
    return {"message": "Logged out"}


# ── Me ────────────────────────────────────────────────────────────────────────

@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return UserOut.from_user(current_user)
