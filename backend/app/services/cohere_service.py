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
        "1. PERFORMANCE SUMMARY — grade trajectory, strengths, late/missing patterns.",
        "2. CONVERSATION SUMMARY — key points from recent teacher-student messages.",
        "3. TEACHER ACTION ITEMS — what the teacher still needs to do.",
        "4. STUDENT ACTION ITEMS — what the student still needs to do.\n",
        "Be concise. Use bullet points within each section.",
    ]
    return "\n".join(lines)


@dataclass
class SummaryResult:
    """Bundles the generated text with billed token counts from Cohere."""
    text:          str
    input_tokens:  int
    output_tokens: int

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens


def generate_summary(prompt: str, max_retries: int = 4) -> SummaryResult:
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
