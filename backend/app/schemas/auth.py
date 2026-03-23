import re
from datetime import datetime
from pydantic import BaseModel, EmailStr, field_validator


class UserRegister(BaseModel):
    username: str
    email:    EmailStr
    password: str

    @field_validator("username")
    @classmethod
    def username_valid(cls, v: str) -> str:
        if not (3 <= len(v) <= 50):
            raise ValueError("Username must be 3–50 characters")
        if not re.match(r"^[a-zA-Z0-9_-]+$", v):
            raise ValueError("Only letters, digits, underscores and hyphens allowed")
        return v

    @field_validator("password")
    @classmethod
    def password_strength(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Must contain at least one uppercase letter")
        if not re.search(r"[0-9]", v):
            raise ValueError("Must contain at least one digit")
        return v


class UserLogin(BaseModel):
    username:    str
    password:    str
    remember_me: bool = False


class UserUpdateCanvas(BaseModel):
    """Used by PATCH /auth/canvas to set per-user Canvas credentials."""
    canvas_base_url:     str
    canvas_access_token: str

    @field_validator("canvas_base_url")
    @classmethod
    def normalize_url(cls, v: str) -> str:
        return v.rstrip("/")


class TokenResponse(BaseModel):
    access_token: str
    token_type:   str = "bearer"
    expires_in:   int


class UserOut(BaseModel):
    id:                 int
    username:           str
    email:              str
    is_active:          bool
    created_at:         datetime
    last_login_at:      datetime | None = None
    canvas_base_url:    str | None = None
    canvas_configured:  bool = False   # True if token is set; token itself is never exposed

    model_config = {"from_attributes": True}

    @classmethod
    def from_user(cls, user) -> "UserOut":
        return cls(
            id                = user.id,
            username          = user.username,
            email             = user.email,
            is_active         = user.is_active,
            created_at        = user.created_at,
            last_login_at     = user.last_login_at,
            canvas_base_url   = user.canvas_base_url,
            canvas_configured = bool(user.canvas_access_token),
        )
