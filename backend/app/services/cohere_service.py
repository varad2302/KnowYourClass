"""
Cohere summarization service.
"""

import logging
import time
from dataclasses import dataclass

import cohere
from cohere.errors.too_many_requests_error import TooManyRequestsError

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
    # Shuffle isn't strictly needed anymore since we force Chain of Thought,
    # but we will keep randomizing just in case.
    import random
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
1. Prioritize Weaknesses: Review the student's performance in assignments/exams. You MUST generate a question related to a topic where the student struggled, mapping their weakness to the relevant Document from the CLASS TOPICS.
2. If the student is doing well across all assignments, challenge them with a more advanced question from the material.
3. The answer must be derivable from the provided CLASS TOPICS.
4. DO NOT join two or more questions using 'and' or 'or' to pass it off as a single question.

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


def summarize_document_topics(text: str) -> str:
    # We clip the text to 30,000 characters to ensure it stays within token limits
    # of the model while still extracting plenty of topics for large documents.
    prompt = f"""Process the following document text and output a comprehensive outline of the topics and subtopics covered.
Instead of just listing slide titles or chapter headings, you MUST include a very brief (1-2 sentence) descriptive summary for each topic detailing exactly what concepts are actually taught within it (e.g., if a slide is named "Interacting with Machines", your output should be something like "Interacting with Machines: Overview of differences between using GUI and CLI").

Document Text:
{text[:450000]}

CRITICAL: You must output ONLY the generated outline and absolutely nothing else. Do not start with "Here are the topics" or any conversational filler. Format with strict numbered bullets (e.g. 1. Topic: [Brief description], 1.1 Subtopic: [Brief description]).
"""
    result = generate_summary(prompt)
    return result.text


@dataclass
class SummaryResult:
    """Bundles the generated text with billed token counts from Cohere."""
    text:          str
    input_tokens:  int
    output_tokens: int

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens


def generate_summary(prompt: str, max_retries: int = 4, temperature: float = 0.3) -> SummaryResult:
    """
    Call Cohere Chat and return a SummaryResult with text + token usage.
    Retries up to max_retries times on 429 TooManyRequests.
    """
    co      = cohere.ClientV2(api_key=settings.cohere_api_key)
    backoff = 60

    for attempt in range(max_retries):
        try:
            response = co.chat(
                model    = settings.cohere_model,
                messages = [{"role": "user", "content": prompt}],
                temperature = temperature,
            )
            billed = response.usage.billed_units
            return SummaryResult(
                text          = response.message.content[0].text,
                input_tokens  = int(billed.input_tokens  or 0),
                output_tokens = int(billed.output_tokens or 0),
            )

        except TooManyRequestsError:
            if attempt == max_retries - 1:
                logger.error("Cohere 429 — exhausted %d retries, giving up.", max_retries)
                raise

            wait = backoff + attempt * 30
            logger.warning(
                "Cohere 429 (attempt %d/%d) — waiting %ds…",
                attempt + 1, max_retries, wait,
            )
            time.sleep(wait)

    raise RuntimeError("generate_summary: exhausted all retries")  # unreachable
