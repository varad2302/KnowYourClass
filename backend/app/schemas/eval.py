from pydantic import BaseModel
from typing import List

class RelevanceScoreRequest(BaseModel):
    question: str
    course_id: int

class DocumentRelevance(BaseModel):
    document_id: int
    filename: str
    score: float

class RelevanceScoreResponse(BaseModel):
    relevance_scores: List[DocumentRelevance]

class EvaluateRequest(BaseModel):
    question: str
    course_id: int

class EvaluateResponse(BaseModel):
    difficulty: str
