from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.crud import student_cache as crud
from app.models.user import User
from app.schemas.student_cache import (
    DeleteResponse, StudentCacheCreate, StudentCacheListResponse,
    StudentCacheResponse, StudentCacheUpdate, StudentSummaryResponse,
)
from app.services import canvas as canvas_svc
from app.services import llm_service as llm_svc
from app.services.auth import get_current_user
from app.services.hashing import compute_hash

router = APIRouter(prefix="/students", tags=["Students"])


def _require_canvas(user: User) -> tuple[str, str]:
    """Raise 403 if the user hasn't configured Canvas credentials yet."""
    if not user.canvas_base_url or not user.canvas_access_token:
        raise HTTPException(
            status_code=403,
            detail="Canvas credentials not configured. Go to Profile and save your Canvas URL and token first.",
        )
    return user.canvas_base_url, user.canvas_access_token


@router.get("/list", response_model=StudentCacheListResponse)
def list_students(
    course_id: int   = Query(...),
    skip:      int   = Query(0, ge=0),
    limit:     int   = Query(100, ge=1, le=500),
    db:        Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    total, students = crud.list_students(
        db, owner_id=current_user.id, course_id=course_id, skip=skip, limit=limit
    )
    return StudentCacheListResponse(course_id=course_id, total=total, students=students)


@router.get("/summary", response_model=StudentSummaryResponse)
def get_student_summary(
    name:      str = Query(...),
    course_id: int = Query(...),
    summary_type: str = Query("detailed"),
    force_refresh: bool = Query(False),
    llm_provider: str = Query("cohere"),
    db:        Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    canvas_base_url, canvas_access_token = _require_canvas(current_user)

    try:
        enrollment = canvas_svc.find_student_enrollment(
            course_id, name, canvas_base_url, canvas_access_token
        )
    except Exception as exc:
        raise HTTPException(502, f"Canvas API error: {exc}")

    if not enrollment:
        raise HTTPException(404, f"No student matching '{name}' in course {course_id}.")

    user        = enrollment.get("user", {})
    user_id     = enrollment["user_id"]
    full_name   = user.get("name", name)

    try:
        assignment_map = canvas_svc.fetch_assignments(course_id, canvas_base_url, canvas_access_token)
        canvas_data    = canvas_svc.fetch_student_canvas_data(
            course_id, enrollment, assignment_map, canvas_base_url, canvas_access_token
        )
    except Exception as exc:
        raise HTTPException(502, f"Canvas API error: {exc}")

    new_hash = compute_hash(canvas_data)
    cached   = crud.get_student(db, owner_id=current_user.id, course_id=course_id, user_id=user_id)

    if not force_refresh and cached and cached.canvas_data_hash == new_hash:
        has_summary = (summary_type == "detailed" and cached.summary) or (summary_type == "concise" and cached.concise_summary)
        if has_summary:
            crud.patch_student(db, current_user.id, course_id, user_id,
                               StudentCacheUpdate(canvas_data=canvas_data))
            return StudentSummaryResponse(
                user_id=user_id, student_name=cached.student_name,
                sis_user_id=cached.sis_user_id, summary=cached.summary,
                concise_summary=cached.concise_summary,
                summary_generated_at=cached.summary_generated_at,
                canvas_refreshed_at=datetime.now(timezone.utc), source="cache",
            )

    try:
        detailed_text = cached.summary if cached else None
        concise_text = cached.concise_summary if cached else None
        
        result = None
        if summary_type == "detailed":
            prompt  = llm_svc.build_prompt(full_name, course_id, canvas_data)
            result = llm_svc.generate_summary(prompt, provider=llm_provider)
            detailed_text = result.text
        elif summary_type == "concise":
            sw_prompt = llm_svc.build_smartwatch_prompt(full_name, course_id, canvas_data)
            result = llm_svc.generate_summary(sw_prompt, provider=llm_provider)
            concise_text = result.text
            
    except Exception as exc:
        raise HTTPException(502, f"Cohere API error: {exc}")

    now    = datetime.now(timezone.utc)
    source = "generated" if not cached else "refreshed"

    crud.upsert_student(db, owner_id=current_user.id, user_id=user_id,
        data=StudentCacheCreate(
            course_id=course_id, student_name=full_name,
            sis_user_id=user.get("sis_user_id"), canvas_data=canvas_data, 
            summary=detailed_text, concise_summary=concise_text,
        ))

    return StudentSummaryResponse(
        user_id=user_id, student_name=full_name, sis_user_id=user.get("sis_user_id"),
        summary=detailed_text, concise_summary=concise_text, 
        summary_generated_at=now, canvas_refreshed_at=now, source=source,
        cohere_input_tokens  = result.input_tokens if result else None,
        cohere_output_tokens = result.output_tokens if result else None,
        cohere_total_tokens  = result.total_tokens if result else None,
    )


@router.get("/{user_id}", response_model=StudentSummaryResponse)
def get_student(
    user_id:       int,
    course_id:     int  = Query(...),
    force_refresh: bool = Query(False),
    summary_type:  str  = Query("detailed"),
    llm_provider:  str  = Query("cohere"),
    db:            Session = Depends(get_db),
    current_user:  User    = Depends(get_current_user),
):
    if not force_refresh:
        cached = crud.get_student(db, owner_id=current_user.id, course_id=course_id, user_id=user_id)
        has_cached_type = cached and ((summary_type == "detailed" and cached.summary) or (summary_type == "concise" and cached.concise_summary))
        if not has_cached_type:
            raise HTTPException(404, f"No cached {summary_type} record for user {user_id} in course {course_id}. Force refresh required to backfill summaries.")
        return StudentSummaryResponse(
            user_id=user_id, student_name=cached.student_name,
            sis_user_id=cached.sis_user_id, summary=cached.summary,
            concise_summary=cached.concise_summary,
            summary_generated_at=cached.summary_generated_at,
            canvas_refreshed_at=cached.canvas_refreshed_at, source="cache",
        )

    canvas_base_url, canvas_access_token = _require_canvas(current_user)

    try:
        assignment_map = canvas_svc.fetch_assignments(course_id, canvas_base_url, canvas_access_token)
        enrollments    = canvas_svc.paginate(
            f"{canvas_base_url}/api/v1/courses/{course_id}/enrollments",
            canvas_access_token,
            params={"type[]": "StudentEnrollment", "user_id": user_id, "per_page": 1},
        )
    except Exception as exc:
        raise HTTPException(502, f"Canvas API error: {exc}")

    if not enrollments:
        raise HTTPException(404, f"Canvas user {user_id} not found in course {course_id}.")

    enrollment  = enrollments[0]
    canvas_data = canvas_svc.fetch_student_canvas_data(
        course_id, enrollment, assignment_map, canvas_base_url, canvas_access_token
    )
    new_hash = compute_hash(canvas_data)
    cached   = crud.get_student(db, owner_id=current_user.id, course_id=course_id, user_id=user_id)

    if cached and cached.canvas_data_hash == new_hash:
        has_summary = (summary_type == "detailed" and cached.summary) or (summary_type == "concise" and cached.concise_summary)
        if has_summary:
            crud.patch_student(db, current_user.id, course_id, user_id,
                               StudentCacheUpdate(canvas_data=canvas_data))
            return StudentSummaryResponse(
                user_id=user_id, student_name=cached.student_name,
                sis_user_id=cached.sis_user_id, summary=cached.summary,
                concise_summary=cached.concise_summary,
                summary_generated_at=cached.summary_generated_at,
                canvas_refreshed_at=datetime.now(timezone.utc), source="cache",
            )

    detailed_text = cached.summary if cached else None
    concise_text = cached.concise_summary if cached else None
    result = None
    
    if summary_type == "detailed":
        prompt  = llm_svc.build_prompt(cached.student_name if cached else f"User {user_id}", course_id, canvas_data)
        result = llm_svc.generate_summary(prompt, provider=llm_provider)
        detailed_text = result.text
    elif summary_type == "concise":
        sw_prompt = llm_svc.build_smartwatch_prompt(cached.student_name if cached else f"User {user_id}", course_id, canvas_data)
        result = llm_svc.generate_summary(sw_prompt, provider=llm_provider)
        concise_text = result.text
        
    now     = datetime.now(timezone.utc)

    crud.upsert_student(db, owner_id=current_user.id, user_id=user_id,
        data=StudentCacheCreate(
            course_id=course_id,
            student_name=enrollment.get("user", {}).get("name", f"User {user_id}"),
            sis_user_id=enrollment.get("sis_user_id"),
            canvas_data=canvas_data, summary=detailed_text, concise_summary=concise_text,
        ))

    return StudentSummaryResponse(
        user_id=user_id,
        student_name=enrollment.get("user", {}).get("name", f"User {user_id}"),
        sis_user_id=enrollment.get("sis_user_id"),
        summary=detailed_text, concise_summary=concise_text, 
        summary_generated_at=now, canvas_refreshed_at=now,
        source="refreshed" if cached else "generated",
        cohere_input_tokens  = result.input_tokens if result else None,
        cohere_output_tokens = result.output_tokens if result else None,
        cohere_total_tokens  = result.total_tokens if result else None,
    )


@router.post("/{user_id}/cache", response_model=StudentCacheResponse)
def create_cache(
    user_id: int,
    body:    StudentCacheCreate,
    db:      Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record = crud.upsert_student(db, owner_id=current_user.id, user_id=user_id, data=body)
    return record


@router.patch("/{user_id}/cache", response_model=StudentCacheResponse)
def patch_cache(
    user_id:   int,
    course_id: int = Query(...),
    body:      StudentCacheUpdate = ...,
    db:        Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record = crud.patch_student(db, owner_id=current_user.id, course_id=course_id,
                                user_id=user_id, data=body)
    if not record:
        raise HTTPException(404, f"No record for user {user_id} in course {course_id}.")
    return record


@router.delete("/{user_id}/cache", response_model=DeleteResponse)
def delete_cache(
    user_id:   int,
    course_id: int = Query(...),
    db:        Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    deleted = crud.delete_student(db, owner_id=current_user.id, course_id=course_id, user_id=user_id)
    if not deleted:
        raise HTTPException(404, f"No record for user {user_id} in course {course_id}.")
    return DeleteResponse(deleted=True)


from pydantic import BaseModel
class QuestionResponse(BaseModel):
    question: str
    cohere_total_tokens: int

@router.post("/{user_id}/generate-question", response_model=QuestionResponse)
def generate_question(
    user_id: int,
    course_id: int = Query(...),
    llm_provider: str = Query("cohere"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.models.document import Document, DocumentStatus
    from sqlalchemy import select
    
    cached = crud.get_student(db, owner_id=current_user.id, course_id=course_id, user_id=user_id)
    if not cached or not cached.summary:
        raise HTTPException(404, "Student summary not found. Please refresh student data first.")
        
    stmt = select(Document).where(
        Document.owner_id == current_user.id,
        Document.status.in_([DocumentStatus.TAUGHT, DocumentStatus.CURRENTLY_TEACHING])
    )
    docs = db.scalars(stmt).all()
    if not docs:
        raise HTTPException(404, "No documents marked as 'taught' or 'currently teaching'.")
        
    doc_texts = [d.topic_summary for d in docs]
    
    prompt = llm_svc.build_question_prompt(cached.student_name, cached.summary, doc_texts)
    result = llm_svc.generate_summary(prompt, temperature=0.9, provider=llm_provider)
    
    import json
    raw_text = result.text.strip()
    if raw_text.startswith("```json"):
        raw_text = raw_text[7:]
    elif raw_text.startswith("```"):
        raw_text = raw_text[3:]
    if raw_text.endswith("```"):
        raw_text = raw_text[:-3]
        
    try:
        data = json.loads(raw_text.strip())
        final_question = data.get("question", raw_text)
    except Exception:
        final_question = raw_text
    
    return QuestionResponse(question=final_question, cohere_total_tokens=result.total_tokens)

from app.schemas.eval import RelevanceScoreRequest, RelevanceScoreResponse, EvaluateRequest, EvaluateResponse
from app.services.eval import calculate_relevance_scores, evaluate_difficulty

@router.post("/{user_id}/question-metrics", response_model=RelevanceScoreResponse)
def get_question_metrics(
    user_id: int,
    body: RelevanceScoreRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.models.document import Document, DocumentStatus
    from sqlalchemy import select
    
    stmt = select(Document).where(
        Document.owner_id == current_user.id,
        Document.status.in_([DocumentStatus.TAUGHT, DocumentStatus.CURRENTLY_TEACHING])
    )
    docs = db.scalars(stmt).all()
    if not docs:
        return RelevanceScoreResponse(relevance_scores=[])
        
    # The metrics service expects an object with id, filename, and topic_summary
    results = calculate_relevance_scores(body.question, docs)
    return RelevanceScoreResponse(relevance_scores=results)

@router.post("/{user_id}/evaluate-question", response_model=EvaluateResponse)
def evaluate_question(
    user_id: int,
    body: EvaluateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from app.models.document import Document, DocumentStatus
    from sqlalchemy import select
    
    stmt = select(Document).where(
        Document.owner_id == current_user.id,
        Document.status.in_([DocumentStatus.TAUGHT, DocumentStatus.CURRENTLY_TEACHING])
    )
    docs = db.scalars(stmt).all()
    if not docs:
        # Default fallback if no docs are available for context
        difficulty = evaluate_difficulty(body.question, [])
        return EvaluateResponse(difficulty=difficulty)
        
    doc_texts = [d.topic_summary for d in docs if d.topic_summary is not None]
    difficulty = evaluate_difficulty(body.question, doc_texts)
    
    return EvaluateResponse(difficulty=difficulty)
