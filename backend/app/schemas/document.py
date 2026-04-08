from datetime import datetime
from pydantic import BaseModel, ConfigDict
from app.models.document import DocumentStatus

class DocumentBase(BaseModel):
    filename: str
    status: DocumentStatus

class DocumentCreate(BaseModel):
    filename: str
    topic_summary: str

class DocumentUpdate(BaseModel):
    status: DocumentStatus | None = None
    topic_summary: str | None = None

class DocumentResponse(DocumentBase):
    id: int
    topic_summary: str
    created_at: datetime
    updated_at: datetime
    
    model_config = ConfigDict(from_attributes=True)

class DocumentListResponse(BaseModel):
    total: int
    documents: list[DocumentResponse]
