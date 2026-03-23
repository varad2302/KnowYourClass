from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Integer, String
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id              = Column(Integer, primary_key=True, index=True)
    username        = Column(String(50),  unique=True, index=True, nullable=False)
    email           = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    is_active       = Column(Boolean, default=True, nullable=False)
    created_at      = Column(DateTime(timezone=True),
                             default=lambda: datetime.now(timezone.utc), nullable=False)
    last_login_at   = Column(DateTime(timezone=True), nullable=True)

    # Per-user Canvas credentials — each TA/Teacher brings their own.
    # canvas_base_url scopes the institution (e.g. https://psu.instructure.com).
    # Together with course_id they form a globally unique course namespace.
    canvas_base_url     = Column(String(512), nullable=True)
    canvas_access_token = Column(String(512), nullable=True)
