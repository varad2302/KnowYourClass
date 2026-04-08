from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.services.auth import get_current_user
from app.crud import document as crud
from app.schemas.document import DocumentCreate, DocumentUpdate, DocumentResponse, DocumentListResponse
from app.services import document_parser, llm_service

router = APIRouter(prefix="/documents", tags=["Documents"])

@router.post("/", response_model=DocumentResponse)
async def upload_document(
    file: UploadFile = File(...),
    llm_provider: str = Query("cohere"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    try:
        extracted_text = document_parser.extract_text(file)
        # Pass to selected LLM to generate topics
        topic_summary = llm_service.summarize_document_topics(extracted_text, provider=llm_provider)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    
    doc_create = DocumentCreate(
        filename=file.filename,
        topic_summary=topic_summary
    )
    doc = crud.create_document(db, current_user.id, doc_create)
    return doc

@router.get("/", response_model=DocumentListResponse)
def list_documents(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    total, docs = crud.list_documents(db, current_user.id, skip, limit)
    return DocumentListResponse(total=total, documents=docs)

@router.patch("/{doc_id}", response_model=DocumentResponse)
def update_document_status(
    doc_id: int,
    body: DocumentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    doc = crud.update_document(db, current_user.id, doc_id, body)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc

@router.delete("/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    success = crud.delete_document(db, current_user.id, doc_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"detail": "Document deleted successfully"}
