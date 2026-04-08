from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.types import JSON
from app.core.database import Base


class StudentCache(Base):
    """
    Stores Canvas data and Cohere summaries per student, scoped to the
    app user (owner) who populated it.

    The unique key is (owner_id, course_id, user_id):
      - owner_id   : app user (TA/Teacher) — isolates data between users
      - course_id  : Canvas course integer — same int can exist at many universities
      - user_id    : Canvas student integer — same int can exist at many universities
    Without owner_id, two TAs at different universities with course_id=12345
    and a student user_id=99 would collide on the same row.
    """
    __tablename__ = "student_cache"
    __table_args__ = (
        UniqueConstraint("owner_id", "course_id", "user_id", name="uq_owner_course_user"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)

    # ── Ownership ─────────────────────────────────────────────────────────────
    # FK → users.id — every record belongs to exactly one app user.
    # Records are never visible or writable across owner boundaries.
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False, index=True,
    )

    # ── Canvas identifiers ────────────────────────────────────────────────────
    course_id:    Mapped[int]      = mapped_column(Integer, nullable=False, index=True)
    user_id:      Mapped[int]      = mapped_column(Integer, nullable=False, index=True)
    student_name: Mapped[str]      = mapped_column(String(255), nullable=False, index=True)
    sis_user_id:  Mapped[str|None] = mapped_column(String(100), nullable=True)

    canvas_data:      Mapped[dict|None] = mapped_column(JSON,        nullable=True)
    canvas_data_hash: Mapped[str|None]  = mapped_column(String(64),  nullable=True)
    summary:          Mapped[str|None]  = mapped_column(Text,        nullable=True)
    concise_summary:  Mapped[str|None]  = mapped_column(Text,        nullable=True)

    canvas_refreshed_at:  Mapped[datetime|None] = mapped_column(DateTime(timezone=True), nullable=True)
    summary_generated_at: Mapped[datetime|None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<StudentCache owner={self.owner_id} course={self.course_id} user={self.user_id}>"
