from datetime import datetime, timezone
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.models.student_cache import StudentCache
from app.schemas.student_cache import StudentCacheCreate, StudentCacheUpdate
from app.services.hashing import compute_hash


def get_student(
    db: Session, owner_id: int, course_id: int, user_id: int,
) -> StudentCache | None:
    return (
        db.query(StudentCache)
        .filter(
            StudentCache.owner_id  == owner_id,
            StudentCache.course_id == course_id,
            StudentCache.user_id   == user_id,
        )
        .first()
    )


def get_student_by_name(
    db: Session, owner_id: int, course_id: int, name: str,
) -> StudentCache | None:
    return (
        db.query(StudentCache)
        .filter(
            StudentCache.owner_id  == owner_id,
            StudentCache.course_id == course_id,
            func.lower(StudentCache.student_name).contains(name.lower()),
        )
        .first()
    )


def list_students(
    db: Session, owner_id: int, course_id: int, skip: int = 0, limit: int = 100,
) -> tuple[int, list[StudentCache]]:
    query = db.query(StudentCache).filter(
        StudentCache.owner_id  == owner_id,
        StudentCache.course_id == course_id,
    )
    total    = query.count()
    students = query.order_by(StudentCache.student_name).offset(skip).limit(limit).all()
    return total, students


def get_all_hashes(
    db: Session, owner_id: int, course_id: int,
) -> dict[int, str]:
    rows = (
        db.query(StudentCache.user_id, StudentCache.canvas_data_hash)
        .filter(
            StudentCache.owner_id  == owner_id,
            StudentCache.course_id == course_id,
        )
        .all()
    )
    return {row.user_id: row.canvas_data_hash for row in rows if row.canvas_data_hash}


def upsert_student(
    db: Session, owner_id: int, user_id: int, data: StudentCacheCreate,
) -> StudentCache:
    now      = datetime.now(timezone.utc)
    new_hash = compute_hash(data.canvas_data)
    existing = get_student(db, owner_id, data.course_id, user_id)

    if existing:
        existing.student_name        = data.student_name
        existing.sis_user_id         = data.sis_user_id
        existing.canvas_data         = data.canvas_data
        existing.canvas_data_hash    = new_hash
        existing.summary             = data.summary
        existing.concise_summary     = data.concise_summary
        existing.canvas_refreshed_at = now
        existing.summary_generated_at = now
        existing.updated_at          = now
        db.commit()
        db.refresh(existing)
        return existing

    record = StudentCache(
        owner_id             = owner_id,
        course_id            = data.course_id,
        user_id              = user_id,
        student_name         = data.student_name,
        sis_user_id          = data.sis_user_id,
        canvas_data          = data.canvas_data,
        canvas_data_hash     = new_hash,
        summary              = data.summary,
        concise_summary      = data.concise_summary,
        canvas_refreshed_at  = now,
        summary_generated_at = now,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def patch_student(
    db: Session, owner_id: int, course_id: int, user_id: int, data: StudentCacheUpdate,
) -> StudentCache | None:
    record = get_student(db, owner_id, course_id, user_id)
    if not record:
        return None
    now = datetime.now(timezone.utc)
    if data.student_name is not None: record.student_name = data.student_name
    if data.sis_user_id  is not None: record.sis_user_id  = data.sis_user_id
    if data.canvas_data  is not None:
        record.canvas_data         = data.canvas_data
        record.canvas_data_hash    = compute_hash(data.canvas_data)
        record.canvas_refreshed_at = now
    if data.summary is not None:
        record.summary             = data.summary
        record.summary_generated_at = now
    if data.concise_summary is not None:
        record.concise_summary     = data.concise_summary
    record.updated_at = now
    db.commit()
    db.refresh(record)
    return record


def delete_student(
    db: Session, owner_id: int, course_id: int, user_id: int,
) -> bool:
    record = get_student(db, owner_id, course_id, user_id)
    if not record:
        return False
    db.delete(record)
    db.commit()
    return True
