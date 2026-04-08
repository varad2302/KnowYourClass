from sqlalchemy.orm import Session
from sqlalchemy import select, func
from typing import Tuple, List

from app.models.document import Document
from app.schemas.document import DocumentCreate, DocumentUpdate

def create_document(db: Session, owner_id: int, data: DocumentCreate) -> Document:
    doc = Document(
        owner_id=owner_id,
        filename=data.filename,
        topic_summary=data.topic_summary
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc

def get_document(db: Session, owner_id: int, document_id: int) -> Document | None:
    stmt = select(Document).where(
        Document.owner_id == owner_id,
        Document.id == document_id
    )
    return db.execute(stmt).scalar_one_or_none()

def list_documents(db: Session, owner_id: int, skip: int = 0, limit: int = 100) -> Tuple[int, List[Document]]:
    # Total count
    count_stmt = select(func.count()).select_from(Document).where(Document.owner_id == owner_id)
    total = db.execute(count_stmt).scalar_one()

    # Data
    stmt = (
        select(Document)
        .where(Document.owner_id == owner_id)
        .order_by(Document.created_at.asc())
        .offset(skip).limit(limit)
    )
    results = db.scalars(stmt).all()
    return total, list(results)

def update_document(db: Session, owner_id: int, document_id: int, data: DocumentUpdate) -> Document | None:
    doc = get_document(db, owner_id, document_id)
    if not doc:
        return None
    if data.status is not None:
        doc.status = data.status
    if data.topic_summary is not None:
        doc.topic_summary = data.topic_summary
    db.commit()
    db.refresh(doc)
    return doc

def delete_document(db: Session, owner_id: int, document_id: int) -> bool:
    doc = get_document(db, owner_id, document_id)
    if not doc:
        return False
    db.delete(doc)
    db.commit()
    return True
