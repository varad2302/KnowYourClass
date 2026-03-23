# app/routers/canvas.py

from fastapi import APIRouter, Depends, HTTPException
import httpx
from app.models.user import User
from app.services.auth import get_current_user

router = APIRouter(prefix="/canvas", tags=["Canvas"])


def _require_canvas(user: User) -> tuple[str, str]:
    """Enforce that the authenticated user has saved Canvas credentials."""
    if not user.canvas_base_url or not user.canvas_access_token:
        raise HTTPException(
            status_code=403,
            detail="Canvas credentials not configured. Go to Profile and save your Canvas URL and token first.",
        )
    return user.canvas_base_url, user.canvas_access_token


@router.get("/courses")
async def get_courses(
    current_user: User = Depends(get_current_user),   # ← now auth-gated
):
    """Proxy: fetch teacher/TA courses from the current user's Canvas institution."""
    canvas_base_url, canvas_access_token = _require_canvas(current_user)

    url    = f"{canvas_base_url}/api/v1/courses"
    params = {"enrollment_type": "ta", "enrollment_state": "active", "per_page": 100}
    headers = {"Authorization": f"Bearer {canvas_access_token}"}

    async with httpx.AsyncClient(timeout=30) as client:
        res = await client.get(url, headers=headers, params=params)

    if res.status_code != 200:
        raise HTTPException(status_code=res.status_code, detail=res.json())
    return res.json()


@router.get("/courses/{course_id}/enrollments")
async def get_enrollments(
    course_id: int,
    current_user: User = Depends(get_current_user),   # ← now auth-gated
):
    """Proxy: fetch active student enrollments for a course."""
    canvas_base_url, canvas_access_token = _require_canvas(current_user)

    url    = f"{canvas_base_url}/api/v1/courses/{course_id}/enrollments"
    params = {"type[]": "StudentEnrollment", "state[]": "active", "per_page": 100}
    headers = {"Authorization": f"Bearer {canvas_access_token}"}

    async with httpx.AsyncClient(timeout=30) as client:
        res = await client.get(url, headers=headers, params=params)

    if res.status_code != 200:
        raise HTTPException(status_code=res.status_code, detail=res.json())
    return res.json()