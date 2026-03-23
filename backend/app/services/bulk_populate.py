"""
Bulk cache population service — sequential and batched modes.
Supports graceful cancellation via run-scoped asyncio.Event.
"""

import asyncio
import json
import logging
import time
import uuid
from datetime import datetime, timezone as tz
from typing import AsyncGenerator

from sqlalchemy.orm import Session

from app.services.canvas import (
    fetch_student_canvas_data,
    fetch_assignments,
    paginate,
    fetch_all_submissions_batched,
    fetch_course_conversations_batched,
)
from app.services.cohere_service import build_prompt, generate_summary
from app.services.hashing import compute_hash
from app.crud.student_cache import upsert_student
from app.schemas.student_cache import StudentCacheCreate
from cohere.errors.too_many_requests_error import TooManyRequestsError

logger = logging.getLogger(__name__)


# ── Run registry ──────────────────────────────────────────────────────────────

_active_runs: dict[str, asyncio.Event] = {}


def create_run() -> tuple[str, asyncio.Event]:
    run_id = str(uuid.uuid4())
    _active_runs[run_id] = asyncio.Event()
    return run_id, _active_runs[run_id]


def cancel_run(run_id: str) -> bool:
    event = _active_runs.get(run_id)
    if event:
        event.set()
        return True
    return False


def _finish_run(run_id: str) -> None:
    _active_runs.pop(run_id, None)


# ── Token bucket ──────────────────────────────────────────────────────────────

class AsyncTokenBucket:
    """Async-safe token bucket. Starts empty — no initial burst."""

    def __init__(self, rate_per_minute: int = 8):
        self._rate        = rate_per_minute
        self._tokens      = 0.0
        self._last_refill = time.monotonic()
        self._lock        = asyncio.Lock()

    async def acquire(self) -> None:
        while True:
            async with self._lock:
                now     = time.monotonic()
                elapsed = now - self._last_refill
                self._tokens = min(
                    float(self._rate),
                    self._tokens + elapsed * (self._rate / 60.0),
                )
                self._last_refill = now
                if self._tokens >= 1.0:
                    self._tokens -= 1.0
                    return
                wait = (1.0 - self._tokens) * (60.0 / self._rate)
            await asyncio.sleep(wait)


_COHERE_RATE    = 8
_cohere_bucket: AsyncTokenBucket | None = None


def _get_cohere_bucket() -> AsyncTokenBucket:
    global _cohere_bucket
    if _cohere_bucket is None:
        _cohere_bucket = AsyncTokenBucket(rate_per_minute=_COHERE_RATE)
    return _cohere_bucket


# ── Date helper ───────────────────────────────────────────────────────────────

def _fmt_date(iso: str | None) -> str:
    if not iso:
        return "N/A"
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.astimezone().strftime("%Y-%m-%d %H:%M")
    except Exception:
        return iso or "N/A"


# ── Sequential per-student ────────────────────────────────────────────────────

async def _process_one_student(
    bucket:               AsyncTokenBucket,
    cancel_event:         asyncio.Event,
    db:                   Session,
    owner_id:             int,
    course_id:            int,
    enrollment:           dict,
    assignment_map:       dict,
    canvas_base_url:      str,
    canvas_access_token:  str,
) -> dict:
    user_id      = enrollment["user_id"]
    student_name = enrollment.get("user", {}).get("name", f"User {user_id}")
    sis_user_id  = enrollment.get("sis_user_id")

    if cancel_event.is_set():
        return {"user_id": user_id, "name": student_name, "status": "cancelled"}

    try:
        canvas_data = await asyncio.to_thread(
            fetch_student_canvas_data,
            course_id, enrollment, assignment_map,
            canvas_base_url, canvas_access_token,      # ← per-user credentials
        )
        prompt = build_prompt(student_name, course_id, canvas_data)

        MAX_RETRIES = 3
        for attempt in range(MAX_RETRIES):
            if cancel_event.is_set():
                return {"user_id": user_id, "name": student_name, "status": "cancelled"}

            await bucket.acquire()
            try:
                result = await asyncio.to_thread(generate_summary, prompt)
                summary = result.text
                break
            except TooManyRequestsError:
                if attempt == MAX_RETRIES - 1:
                    raise
                wait = 65
                logger.warning("Cohere 429 for %s (attempt %d/%d) — waiting %ds",
                               user_id, attempt + 1, MAX_RETRIES, wait)
                await asyncio.sleep(wait)

        upsert_student(
            db,
            owner_id=owner_id,                         # ← scopes record to this user
            user_id=user_id,
            data=StudentCacheCreate(
                course_id=course_id, student_name=student_name,
                sis_user_id=sis_user_id, canvas_data=canvas_data, summary=summary,
            ),
        )
        return {"user_id": user_id, "name": student_name, "status": "ok"}

    except Exception as exc:
        logger.exception("Failed to process student %s (sequential)", user_id)
        return {"user_id": user_id, "name": student_name,
                "status": "error", "detail": str(exc)}


# ── Batched per-student ───────────────────────────────────────────────────────

async def _process_one_student_batched(
    bucket:               AsyncTokenBucket,
    cancel_event:         asyncio.Event,
    db:                   Session,
    owner_id:             int,
    course_id:            int,
    enrollment:           dict,
    assignment_map:       dict[int, dict],
    all_submissions:      dict[int, list[dict]],
    all_conversations:    dict[int, list[dict]],
) -> dict:
    user_id      = enrollment["user_id"]
    student_name = enrollment.get("user", {}).get("name", f"User {user_id}")
    sis_user_id  = enrollment.get("sis_user_id")
    grades       = enrollment.get("grades", {})

    if cancel_event.is_set():
        return {"user_id": user_id, "name": student_name, "status": "cancelled"}

    try:
        records = []
        for sub in all_submissions.get(user_id, []):
            aid  = sub.get("assignment_id")
            asgn = assignment_map.get(aid, {})
            records.append({
                "assignment":      asgn.get("name", f"Assignment {aid}"),
                "due_at":          _fmt_date(asgn.get("due_at")),
                "points_possible": asgn.get("points_possible"),
                "score":           sub.get("score"),
                "grade":           sub.get("grade"),
                "late":            sub.get("late", False),
                "missing":         sub.get("missing", False),
                "seconds_late":    sub.get("seconds_late", 0),
                "status":          sub.get("workflow_state", ""),
            })

        canvas_data = {
            "enrollment": {
                "user_id": user_id, "name": student_name, "sis_user_id": sis_user_id,
                "grades": {
                    "current_score": grades.get("current_score"),
                    "current_grade": grades.get("current_grade"),
                    "final_score":   grades.get("final_score"),
                    "final_grade":   grades.get("final_grade"),
                },
            },
            "submissions": {
                "total":         len(records),
                "late_count":    sum(1 for r in records if r["late"]),
                "missing_count": sum(1 for r in records if r["missing"]),
                "graded_count":  sum(1 for r in records if r["status"] == "graded"),
                "submissions":   records,
            },
            "conversations": all_conversations.get(user_id, []),
        }

        prompt = build_prompt(student_name, course_id, canvas_data)

        MAX_RETRIES = 3
        for attempt in range(MAX_RETRIES):
            if cancel_event.is_set():
                return {"user_id": user_id, "name": student_name, "status": "cancelled"}

            await bucket.acquire()
            try:
                result = await asyncio.to_thread(generate_summary, prompt)
                summary = result.text
                break
            except TooManyRequestsError:
                if attempt == MAX_RETRIES - 1:
                    raise
                wait = 65
                logger.warning("Cohere 429 for %s (attempt %d/%d) — waiting %ds",
                               user_id, attempt + 1, MAX_RETRIES, wait)
                await asyncio.sleep(wait)

        upsert_student(
            db,
            owner_id=owner_id,                         # ← scopes record to this user
            user_id=user_id,
            data=StudentCacheCreate(
                course_id=course_id, student_name=student_name,
                sis_user_id=sis_user_id, canvas_data=canvas_data, summary=summary,
            ),
        )
        return {"user_id": user_id, "name": student_name, "status": "ok"}

    except Exception as exc:
        logger.exception("Failed to process student %s (batched)", user_id)
        return {"user_id": user_id, "name": student_name,
                "status": "error", "detail": str(exc)}


# ── Shared drain loop ─────────────────────────────────────────────────────────

async def _drain_tasks(
    tasks: list,
    cancel_event: asyncio.Event,
) -> AsyncGenerator[str, None]:
    wrapped   = [asyncio.ensure_future(t) for t in tasks]
    total     = len(wrapped)
    completed = 0
    succeeded = 0
    failed    = 0
    cancelled = 0
    stopping  = False

    for fut in asyncio.as_completed(wrapped):
        result     = await fut
        completed += 1

        if result["status"] == "ok":        succeeded += 1
        elif result["status"] == "cancelled": cancelled += 1
        else:                               failed    += 1

        if result["status"] != "cancelled":
            yield _sse({
                "type":      "progress",
                "completed": completed,
                "total":     total,
                "progress":  round(completed / total * 100),
                "latest":    result,
            })

        if cancel_event.is_set() and not stopping:
            stopping = True
            for f in wrapped:
                if not f.done():
                    f.cancel()
            yield _sse({"type": "status",
                        "message": "Stop requested — draining in-flight records…"})

    status_type = "stopped" if stopping else "done"
    yield _sse({
        "type":      status_type,
        "message":   (f"Stopped early. {succeeded} saved, {cancelled} skipped, {failed} failed."
                      if stopping else
                      f"Completed. {succeeded} succeeded, {failed} failed."),
        "total":     total,
        "succeeded": succeeded,
        "failed":    failed,
        "cancelled": cancelled,
    })


# ── Sequential stream ─────────────────────────────────────────────────────────

async def bulk_populate_stream(
    course_id:            int,
    db:                   Session,
    run_id:               str,
    cancel_event:         asyncio.Event,
    owner_id:             int,             # ← new
    canvas_base_url:      str,             # ← new
    canvas_access_token:  str,             # ← new
) -> AsyncGenerator[str, None]:

    yield _sse({"type": "status", "run_id": run_id,
                "message": "Fetching enrollments from Canvas…", "progress": 0})

    try:
        enrollments = await asyncio.to_thread(
            paginate,
            f"{canvas_base_url}/api/v1/courses/{course_id}/enrollments",
            canvas_access_token,                       # ← pass token to paginate
            {"type[]": "StudentEnrollment", "state[]": "active",
             "include[]": "user", "per_page": 100},
        )
    except Exception as exc:
        yield _sse({"type": "error", "message": f"Canvas fetch failed: {exc}"}); return

    total = len(enrollments)
    if total == 0:
        yield _sse({"type": "done", "message": "No active students found.",
                    "total": 0, "succeeded": 0, "failed": 0, "cancelled": 0}); return

    yield _sse({"type": "status", "message": "Fetching assignments…",
                "progress": 0, "total": total})
    try:
        assignment_map = await asyncio.to_thread(
            fetch_assignments, course_id, canvas_base_url, canvas_access_token
        )
    except Exception as exc:
        yield _sse({"type": "error", "message": f"Assignments fetch failed: {exc}"}); return

    est_str = _estimate(total, _COHERE_RATE)
    yield _sse({"type": "status",
                "message": f"Found {total} students. Est: {est_str}",
                "progress": 0, "total": total, "estimated": est_str})

    bucket = _get_cohere_bucket()
    tasks  = [
        _process_one_student(
            bucket, cancel_event, db,
            owner_id, course_id, e, assignment_map,    # ← owner_id threaded through
            canvas_base_url, canvas_access_token,
        )
        for e in enrollments
    ]

    async for event in _drain_tasks(tasks, cancel_event):
        yield event

    _finish_run(run_id)


# ── Batched stream ────────────────────────────────────────────────────────────

async def bulk_populate_batched_stream(
    course_id:            int,
    db:                   Session,
    run_id:               str,
    cancel_event:         asyncio.Event,
    owner_id:             int,             # ← new
    canvas_base_url:      str,             # ← new
    canvas_access_token:  str,             # ← new
) -> AsyncGenerator[str, None]:

    yield _sse({"type": "status", "run_id": run_id,
                "message": "Fetching enrollments…", "progress": 0})

    try:
        enrollments = await asyncio.to_thread(
            paginate,
            f"{canvas_base_url}/api/v1/courses/{course_id}/enrollments",
            canvas_access_token,
            {"type[]": "StudentEnrollment", "state[]": "active",
             "include[]": "user", "per_page": 100},
        )
    except Exception as exc:
        yield _sse({"type": "error", "message": f"Enrollments fetch failed: {exc}"}); return

    total = len(enrollments)
    if total == 0:
        yield _sse({"type": "done", "message": "No active students found.",
                    "total": 0, "succeeded": 0, "failed": 0, "cancelled": 0}); return

    yield _sse({"type": "status", "message": "Fetching assignments…",
                "progress": 0, "total": total})
    try:
        assignment_map = await asyncio.to_thread(
            fetch_assignments, course_id, canvas_base_url, canvas_access_token
        )
    except Exception as exc:
        yield _sse({"type": "error", "message": f"Assignments fetch failed: {exc}"}); return

    yield _sse({"type": "status", "message": "Fetching all submissions in batch…",
                "progress": 0, "total": total})
    try:
        all_submissions = await asyncio.to_thread(
            fetch_all_submissions_batched, course_id, canvas_base_url, canvas_access_token
        )
    except Exception as exc:
        yield _sse({"type": "error", "message": f"Batch submissions failed: {exc}"}); return

    yield _sse({"type": "status", "message": "Fetching course conversations…",
                "progress": 0, "total": total})
    try:
        all_conversations = await asyncio.to_thread(
            fetch_course_conversations_batched, course_id, canvas_base_url, canvas_access_token
        )
    except Exception as exc:
        logger.warning("Conversations batch failed: %s — continuing without", exc)
        all_conversations = {}

    est_str = _estimate(total, _COHERE_RATE)
    yield _sse({
        "type": "status",
        "message": (f"Canvas data ready. {len(all_submissions)} students have submissions, "
                    f"{len(all_conversations)} conversation threads. Est: {est_str}"),
        "progress": 0, "total": total, "estimated": est_str,
    })

    bucket = _get_cohere_bucket()
    tasks  = [
        _process_one_student_batched(
            bucket, cancel_event, db,
            owner_id, course_id,                       # ← owner_id threaded through
            e, assignment_map, all_submissions, all_conversations,
        )
        for e in enrollments
    ]

    async for event in _drain_tasks(tasks, cancel_event):
        yield event

    _finish_run(run_id)


# ── Helpers ───────────────────────────────────────────────────────────────────

def _estimate(total: int, rate: int) -> str:
    secs = (total / rate) * 60
    return f"~{round(secs)}s" if secs < 120 else f"~{secs / 60:.1f} min"


def _sse(data: dict) -> str:
    return f"data: {json.dumps(data)}\n\n"
