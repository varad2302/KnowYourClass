from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


# ── Request Schemas (what the API receives) ───────────────────────────────────

class StudentCacheCreate(BaseModel):
    """
    Body for POST /students/{user_id}/cache — full upsert.
    Canvas data and summary must be provided by the caller (cold_start.py, etc.).
    The hash is ALWAYS computed server-side from canvas_data; never accepted from caller.
    """
    course_id:    int             = Field(..., description="Canvas course ID")
    student_name: str             = Field(..., description="Full student name")
    sis_user_id:  str | None      = Field(None, description="University student ID")
    canvas_data:  dict[str, Any]  = Field(..., description="Structured Canvas JSON")
    summary:      str | None      = Field(None, description="Pre-generated Cohere summary")
    concise_summary: str | None   = Field(None, description="Short smartwatch summary")


class StudentCacheUpdate(BaseModel):
    """
    Body for PATCH /students/{user_id}/cache — partial update.
    All fields are optional; only provided fields are updated.
    """
    student_name: str | None            = None
    sis_user_id:  str | None            = None
    canvas_data:  dict[str, Any] | None = None   
    summary:      str | None            = None
    concise_summary: str | None         = None


# ── Response Schemas (what the API returns) ───────────────────────────────────

class StudentCacheResponse(BaseModel):
    """
    Full response for GET /students/{user_id} and POST /students/{user_id}/cache.
    canvas_data is intentionally excluded — it is never sent to the iOS app.
    """
    model_config = ConfigDict(from_attributes=True)

    id:                   int
    course_id:            int
    user_id:              int
    student_name:         str
    sis_user_id:          str | None
    canvas_data_hash:     str | None
    summary:              str | None
    concise_summary:      str | None
    canvas_refreshed_at:  datetime | None
    summary_generated_at: datetime | None
    created_at:           datetime
    updated_at:           datetime


class StudentCacheListItem(BaseModel):
    """
    Lightweight response for GET /students/list — no summary or canvas data.
    Used for browsing all students in a course without heavy payloads.
    """
    model_config = ConfigDict(from_attributes=True)

    user_id:              int
    student_name:         str
    sis_user_id:          str | None
    canvas_data_hash:     str | None
    canvas_refreshed_at:  datetime | None
    summary_generated_at: datetime | None
    updated_at:           datetime


class StudentCacheListResponse(BaseModel):
    """Paginated list of students for a course."""
    course_id: int
    total:     int
    students:  list[StudentCacheListItem]


class StudentSummaryResponse(BaseModel):
    """
    Response for GET /students/summary — the main iOS app endpoint.
    Includes summary text + metadata so the app can show staleness info.
    """
    model_config = ConfigDict(from_attributes=True)

    user_id:              int
    student_name:         str
    sis_user_id:          str | None
    summary:              str | None
    concise_summary:      str | None
    summary_generated_at: datetime | None
    canvas_refreshed_at:  datetime | None
    source:               str   

    cohere_input_tokens:  int | None = None
    cohere_output_tokens: int | None = None
    cohere_total_tokens:  int | None = None
    

class DeleteResponse(BaseModel):
    """Response confirming a successful cache deletion."""
    user_id:   int
    course_id: int
    deleted:   bool = True
    message:   str
