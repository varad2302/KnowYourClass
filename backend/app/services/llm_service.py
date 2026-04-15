"""
Unified LLM summarization and generation service.
Supports Cohere, Azure OpenAI, and Google Gemini endpoints based on dynamic provider routing.
"""

import logging
import time
from dataclasses import dataclass
import random

from app.core.config import settings

logger = logging.getLogger(__name__)


def build_prompt(student_name: str, course_id: int, canvas_data: dict) -> str:
    subs  = canvas_data["submissions"]
    convs = canvas_data["conversations"]
    grade = canvas_data["enrollment"]["grades"]

    lines = [
        "You are an academic assistant helping a teacher review a student.",
        f"\nStudent : {student_name}",
        f"Course  : {course_id}",
        "\n--- OVERALL GRADE ---",
        f"Current: {grade.get('current_score')} ({grade.get('current_grade')})",
        f"Final  : {grade.get('final_score')} ({grade.get('final_grade')})",
        f"Late   : {subs['late_count']}  Missing: {subs['missing_count']}",
        "\n--- ASSIGNMENTS ---",
    ]
    for s in subs["submissions"]:
        if s["missing"]:
            status = "MISSING"
        elif s["late"]:
            status = f"LATE +{round(s['seconds_late'] / 3600, 1)}h"
        else:
            status = s["status"]
        score = (f"{s['score']}/{s['points_possible']}"
                 if s["score"] is not None else "ungraded")
        lines.append(f"  [{s['due_at']}] {s['assignment']} | {score} | {status}")

    lines.append("\n--- CONVERSATIONS ---")
    if not convs:
        lines.append("  None on record.")
    else:
        for conv in convs:
            lines.append(f"\nSubject: {conv['subject']}  Last: {conv['last_at']}")
            for msg in conv["messages"]:
                lines.append(f"  [{msg['sent_at']}] {msg['author']}:")
                for line in msg["body"].splitlines():
                    lines.append(f"    {line}")

    lines += [
        "\n--- TASK ---",
        "Produce a concise report with exactly these four sections:\n",
        "1. PERFORMANCE SUMMARY — grade trajectory, topics of strength and weakness (based on assignment/exam scores regardless of submission status), late/missing assignments.",
        "2. CONVERSATION SUMMARY — key points from recent teacher-student messages.",
        "3. TEACHER ACTION ITEMS — what the teacher still needs to do.",
        "4. STUDENT ACTION ITEMS — what the student still needs to do.\n",
        "Be concise. Use bullet points within each section.",
    ]
    return "\n".join(lines)


def build_smartwatch_prompt(student_name: str, course_id: int, canvas_data: dict) -> str:
    subs  = canvas_data["submissions"]
    convs = canvas_data.get("conversations", [])
    grade = canvas_data["enrollment"]["grades"]

    lines = [
        "You are an academic assistant.",
        f"Student: {student_name}",
        f"Grade:   {grade.get('current_score')} ({grade.get('current_grade')})",
        f"Late:    {subs['late_count']}  Missing: {subs['missing_count']}"
    ]
    lines.append("\n--- CONVERSATIONS ---")
    if not convs:
        lines.append("No recent conversations.")
    else:
        for conv in convs[:2]:
            lines.append(f"Subject: {conv['subject']}")
            for msg in conv["messages"][:1]:
                lines.append(f"{msg['author']}: {msg['body'][:100]}...")
                
    lines += [
        "\n--- TASK ---",
        "Produce an extremely concise summary suitable for a smartwatch notification.",
        "It must only include:",
        "1. Where the student stands (grade, missing/late gist).",
        "2. A 1-sentence gist of previous conversations (if any).",
        "CRITICAL: Keep it under 50 words total. Do not include action items or details."
    ]
    return "\n".join(lines)


def build_question_prompt(student_name: str, summary: str, document_texts: list[str]) -> str:
    shuffled_docs = [{"id": i+1, "text": text[:20000]} for i, text in enumerate(document_texts)]
    random.shuffle(shuffled_docs)
    
    docs_context = "\n\n".join([f"--- Document {doc['id']} ---\n{doc['text']}" for doc in shuffled_docs])
    
    prompt = f"""You are a helpful teaching assistant helping to evaluate the student: {student_name}.

--- STUDENT PERFORMANCE SUMMARY ---
{summary}

--- CLASS TOPICS RECENTLY TAUGHT ---
{docs_context}

--- TASK ---
You need to generate a tailored, standalone question to ask {student_name} verbally in class to test their understanding of the material.

RULES:
1. Prioritize Weaknesses: Review the student's performance in assignments/exams. You MUST generate an EXTREMELY DIFFICULT, CONVOLUTED and HIGHLY TECHNICAL question related to a topic where the student struggled, mapping their weakness to the relevant Document from the CLASS TOPICS.
2. If the student is doing well across all assignments, challenge them with a more advanced question from the material.
3. The answer must be derivable from the provided CLASS TOPICS.
4. The question should be verbally answerable (no code or derivations).
5. DO NOT generate compound questions or chained tasks and pass it off as a single question.

You MUST respond in raw JSON format. Your JSON must contain exactly three keys: "identified_weakness", "target_document", and "question".
Example JSON format:
{{
    "identified_weakness": "Student scored 13/25 on pointerlib.c indicating struggles with C pointers.",
    "target_document": "Document 3 covers pointer variables and memory allocation.",
    "question": "Explain the concept of pointer variables in C programming and how they differ from standard variables."
}}

Output ONLY the raw JSON object and nothing else. No markdown wrappers. No commentary.
"""
    return prompt


def summarize_document_topics(text: str, provider: str = "cohere") -> str:
    prompt = f"""Process the following document text and output a comprehensive outline of the topics and subtopics covered.
Instead of just listing slide titles or chapter headings, you MUST include a very brief (1-2 sentence) descriptive summary for each topic detailing exactly what concepts are actually taught within it (e.g., if a slide is named "Interacting with Machines", your output should be something like "Interacting with Machines: Overview of differences between using GUI and CLI").

Document Text:
{text[:450000]}

CRITICAL: You must output ONLY the generated outline and absolutely nothing else. Do not start with "Here are the topics" or any conversational filler. Format with strict numbered bullets (e.g. 1. Topic: [Brief description], 1.1 Subtopic: [Brief description]).
"""
    result = generate_summary(prompt, provider=provider)
    return result.text


@dataclass
class SummaryResult:
    """Bundles the generated text with billed token counts from the LLM provider."""
    text:          str
    input_tokens:  int
    output_tokens: int

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens


def generate_summary(prompt: str, max_retries: int = 4, temperature: float = 0.3, provider: str = "cohere") -> SummaryResult:
    """
    Call the specified LLM Provider and return a SummaryResult with text + token usage.
    """
    backoff = 30
    
    for attempt in range(max_retries):
        try:
            if provider == "azure":
                import openai
                client = openai.AzureOpenAI(
                    api_key=settings.azure_openai_api_key,
                    azure_endpoint=settings.azure_openai_endpoint,
                    api_version=settings.azure_openai_api_version,
                )
                
                # Use JSON response format explicitly if the prompt demands JSON
                is_json_prompt = 'raw JSON format' in prompt
                kwargs = {}
                if is_json_prompt:
                    kwargs['response_format'] = {"type": "json_object"}
                    
                response = client.chat.completions.create(
                    model=settings.azure_openai_deployment_name,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=temperature,
                    **kwargs
                )
                
                return SummaryResult(
                    text=response.choices[0].message.content,
                    input_tokens=response.usage.prompt_tokens,
                    output_tokens=response.usage.completion_tokens,
                )

            elif provider == "gemini":
                import google.generativeai as genai
                genai.configure(api_key=settings.gemini_api_key)
                model = genai.GenerativeModel(settings.gemini_model)
                
                is_json_prompt = 'raw JSON format' in prompt
                
                generation_config = genai.types.GenerationConfig(
                    temperature=temperature,
                    response_mime_type="application/json" if is_json_prompt else "text/plain"
                )
                
                response = model.generate_content(prompt, generation_config=generation_config)
                
                in_toks = 0
                out_toks = 0
                if hasattr(response, "usage_metadata"):
                    in_toks = response.usage_metadata.prompt_token_count
                    out_toks = response.usage_metadata.candidates_token_count
                    
                return SummaryResult(
                    text=response.text,
                    input_tokens=in_toks,
                    output_tokens=out_toks,
                )

            else:
                # Default to Cohere
                import cohere
                from cohere.errors.too_many_requests_error import TooManyRequestsError
                
                co = cohere.ClientV2(api_key=settings.cohere_api_key)
                response = co.chat(
                    model=settings.cohere_model,
                    messages=[{"role": "user", "content": prompt}],
                    temperature=temperature,
                )
                billed = response.usage.billed_units
                return SummaryResult(
                    text=response.message.content[0].text,
                    input_tokens=int(billed.input_tokens or 0),
                    output_tokens=int(billed.output_tokens or 0),
                )
                
        except Exception as exc:
            # Handle rate limiting or general networking errors
            is_429 = "429" in str(exc) or "TooManyRequests" in str(exc) or "Resource exhaustion" in str(exc)
            
            if attempt == max_retries - 1:
                logger.error(f"{provider} API Error — exhausted {max_retries} retries, giving up.")
                raise

            if is_429:
                wait = backoff + attempt * 20
                logger.warning(f"{provider} Rate Limit 429 (attempt {attempt + 1}/{max_retries}) — waiting {wait}s…")
                time.sleep(wait)
            else:
                # If it's a structural error (auth/configuration), fail immediately
                logger.error(f"{provider} Fatal Error: {exc}")
                raise exc

    raise RuntimeError("generate_summary: exhausted all retries")
