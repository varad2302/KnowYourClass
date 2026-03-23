from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User
from app.services.auth import get_current_user
from app.services.bulk_populate import bulk_populate_stream, bulk_populate_batched_stream, create_run, cancel_run

router = APIRouter(prefix="/students", tags=["Students"])


def _require_canvas(user: User) -> tuple[str, str]:
    if not user.canvas_base_url or not user.canvas_access_token:
        raise HTTPException(
            403,
            "Canvas credentials not configured. Go to Profile and save your Canvas URL and token first.",
        )
    return user.canvas_base_url, user.canvas_access_token


@router.post("/bulk-populate/{course_id}")
async def bulk_populate(
    course_id: int,
    db:        Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    canvas_base_url, canvas_access_token = _require_canvas(current_user)
    run_id, cancel_event = create_run()
    return StreamingResponse(
        bulk_populate_stream(
            course_id, db, run_id, cancel_event,
            current_user.id, canvas_base_url, canvas_access_token,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/bulk-populate-batched/{course_id}")
async def bulk_populate_batched(
    course_id: int,
    db:        Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    canvas_base_url, canvas_access_token = _require_canvas(current_user)
    run_id, cancel_event = create_run()
    return StreamingResponse(
        bulk_populate_batched_stream(
            course_id, db, run_id, cancel_event,
            current_user.id, canvas_base_url, canvas_access_token,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/bulk-populate/stop/{run_id}")
async def stop_bulk_populate(run_id: str):
    found = cancel_run(run_id)
    if not found:
        raise HTTPException(404, f"No active run '{run_id}'.")
    return {"status": "stopping", "run_id": run_id}
