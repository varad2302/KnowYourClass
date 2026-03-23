from datetime import datetime, timedelta, timezone
import logging

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError, InvalidHashError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db

logger  = logging.getLogger(__name__)
_bearer = HTTPBearer()

ALGORITHM = "HS256"

_ph = PasswordHasher(
    time_cost    = 3,        # number of iterations
    memory_cost  = 65536,    # 64 MiB RAM per hash
    parallelism  = 2,        # threads
    hash_len     = 32,
    salt_len     = 16,
)


def hash_password(plain: str) -> str:
    return _ph.hash(plain)          # no 72-byte limit, salt is auto-generated


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, plain)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False

def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.access_token_expire_minutes
    )
    return jwt.encode(
        {"sub": str(user_id), "exp": expire,
         "iat": datetime.now(timezone.utc), "type": "access"},
        settings.secret_key, algorithm=ALGORITHM,
    )


def create_refresh_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        days=settings.refresh_token_expire_days
    )
    return jwt.encode(
        {"sub": str(user_id), "exp": expire,
         "iat": datetime.now(timezone.utc), "type": "refresh"},
        settings.secret_key, algorithm=ALGORITHM,
    )


def _decode(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token invalid or expired",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
):
    """FastAPI dependency — attach to any route or router to require auth."""
    from app.models.user import User   # local import avoids circular at module level

    payload = _decode(credentials.credentials)
    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Wrong token type")

    user = db.query(User).filter(
        User.id == int(payload["sub"]), User.is_active == True
    ).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    return user


# Re-export decode for use in the refresh endpoint
decode_token = _decode
