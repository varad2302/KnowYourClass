import math
import logging
import cohere
from app.core.config import settings

logger = logging.getLogger(__name__)

def _cosine_similarity(v1: list[float], v2: list[float]) -> float:
    dot_product = sum(x * y for x, y in zip(v1, v2))
    norm_v1 = math.sqrt(sum(x * x for x in v1))
    norm_v2 = math.sqrt(sum(x * x for x in v2))
    if norm_v1 == 0 or norm_v2 == 0:
        return 0.0
    return dot_product / (norm_v1 * norm_v2)

def calculate_relevance_scores(question: str, documents: list) -> list[dict]:
    """
    Computes cosine similarity using Cohere's /v1/embed API.
    Documents must have 'id', 'filename', and 'topic_summary' attributes.
    Returns a list of dicts: {"document_id": int, "filename": str, "score": float}
    """
    if not documents:
        return []

    doc_subset = [d for d in documents if d.topic_summary]
    if not doc_subset:
        return [{"document_id": d.id, "filename": d.filename, "score": 0.0} for d in documents]

    co = cohere.ClientV2(api_key=settings.cohere_api_key)
    
    try:
        # 1. Generate embedding for the question
        question_response = co.embed(
            texts=[question],
            model="embed-english-v3.0",
            input_type="search_query",
            embedding_types=["float"]
        )
        question_embedding = question_response.embeddings.float_[0]
        
        # 2. Extract text from documents and generate embeddings
        doc_texts = [d.topic_summary for d in doc_subset]
        doc_response = co.embed(
            texts=doc_texts,
            model="embed-english-v3.0",
            input_type="search_document",
            embedding_types=["float"]
        )
        doc_embeddings = doc_response.embeddings.float_
        
        # 3. Compute cosine similarity
        results = []
        for i, doc in enumerate(doc_subset):
            similarity = _cosine_similarity(question_embedding, doc_embeddings[i])
            results.append({
                "document_id": doc.id,
                "filename": doc.filename,
                "score": round(max(0.0, similarity), 4)
            })
            
        # 4. Include documents lacking topic summaries with 0.0 score safely
        processed_ids = {d.id for d in doc_subset}
        for doc in documents:
            if doc.id not in processed_ids:
                results.append({"document_id": doc.id, "filename": doc.filename, "score": 0.0})
            
        # Sort by descending order of similarity
        results.sort(key=lambda x: x["score"], reverse=True)
        return results
        
    except Exception as e:
        logger.error(f"Failed to calculate embeddings via Cohere: {e}")
        return [{"document_id": d.id, "filename": d.filename, "score": 0.0} for d in documents]

def evaluate_difficulty(question: str, topics: list[str]) -> str:
    """
    Evaluates the difficulty of a generated question against a list of document topics.
    Returns precisely 'Easy', 'Medium', or 'Hard'.
    """
    if not topics:
        return "Medium"  # Default when no context is available
        
    co = cohere.ClientV2(api_key=settings.cohere_api_key)
    topics_text = "\n\n".join(topics)
    
    prompt = f"""You are an undergrad student. Given the course topics below and a question, classify the difficulty of the question as Easy, Medium, or Hard based on how advanced or obscure the answer is relative to the provided topics and whether you, as a student, are equiped to handle it.

Topics:
{topics_text}

Question: {question}

Respond with EXACTLY ONE WORD: either Easy, Medium, or Hard. Do not include any other text."""
    
    try:
        response = co.chat(
            model=settings.cohere_model,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.1
        )
        result = response.message.content[0].text.strip()
        
        clean_result = result.replace(".", "").strip().capitalize()
        if clean_result in ["Easy", "Medium", "Hard"]:
            return clean_result
        return "Medium"
    except Exception as e:
        logger.error(f"Failed to evaluate difficulty via Cohere: {e}")
        return "Medium"
