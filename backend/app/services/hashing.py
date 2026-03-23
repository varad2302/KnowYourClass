import hashlib
import json


def _extract_meaningful_fields(canvas_data: dict) -> dict:
    """
    Pull only semantically stable fields for hashing.

    Deliberately excludes:
      - All timestamps (due_at, sent_at, created_at)
      - seconds_late  — dynamically recomputed by Canvas on every API call
      - points_possible — assignment metadata, not student performance
      - URLs, file paths, avatar URLs

    Sorts submissions and conversations to guarantee consistent ordering
    regardless of the order Canvas returns them across API calls.
    """
    subs = canvas_data.get("submissions", {})
    convs = canvas_data.get("conversations", [])
    enr   = canvas_data.get("enrollment", {})

    meaningful_subs = sorted(
        [
            {
                "assignment": s.get("assignment"),
                "score":      s.get("score"),
                "grade":      s.get("grade"),
                "late":       s.get("late"),
                "missing":    s.get("missing"),
                "status":     s.get("status"),
                # seconds_late intentionally omitted
            }
            for s in subs.get("submissions", [])
        ],
        key=lambda s: s.get("assignment") or "",
    )

    meaningful_convs = sorted(
        [
            {
                "subject": c.get("subject"),
                "messages": sorted(
                    [
                        {
                            "author": m.get("author"),
                            "body":   m.get("body"),
                            # sent_at intentionally omitted
                        }
                        for m in c.get("messages", [])
                    ],
                    key=lambda m: (m.get("author") or "", m.get("body") or ""),
                ),
            }
            for c in convs
        ],
        key=lambda c: c.get("subject") or "",
    )

    return {
        "current_score": enr.get("grades", {}).get("current_score"),
        "current_grade": enr.get("grades", {}).get("current_grade"),
        "final_score":   enr.get("grades", {}).get("final_score"),
        "final_grade":   enr.get("grades", {}).get("final_grade"),
        "late_count":    subs.get("late_count"),
        "missing_count": subs.get("missing_count"),
        "submissions":   meaningful_subs,
        "conversations": meaningful_convs,
    }


def compute_hash(canvas_data: dict) -> str:
    """
    SHA-256 of meaningful Canvas fields.
    sort_keys=True ensures dict key ordering never causes false mismatches.
    """
    meaningful = _extract_meaningful_fields(canvas_data)
    return hashlib.sha256(
        json.dumps(meaningful, sort_keys=True).encode()
    ).hexdigest()
