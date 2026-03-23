"""
Canvas API service — all functions accept explicit credentials.

No thread-local sessions: thread pool reuse would cause one user's token
to be used for another user's request if sessions were cached per-thread.
"""
import requests
from datetime import datetime, timezone

_REQUEST_TIMEOUT = 120


def _session(canvas_access_token: str) -> requests.Session:
    """Fresh session with the caller's Canvas token. Lightweight — just sets headers."""
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {canvas_access_token}"})
    return s


def _fmt_date(iso: str | None) -> str:
    if not iso:
        return "N/A"
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.astimezone().strftime("%Y-%m-%d %H:%M")
    except Exception:
        return iso or "N/A"


def paginate(url: str, canvas_access_token: str, params: dict | None = None) -> list[dict]:
    """Follow Canvas Link-header pagination, return all results."""
    sess    = _session(canvas_access_token)
    results = []
    params  = params or {}
    while url:
        resp = sess.get(url, params=params, timeout=_REQUEST_TIMEOUT)
        resp.raise_for_status()
        results.extend(resp.json())
        url    = None
        params = {}
        for part in resp.headers.get("link", "").split(","):
            if 'rel="next"' in part:
                url = part.split(";")[0].strip().strip("<>")
                break
    return results


def fetch_teacher_courses(canvas_base_url: str, canvas_access_token: str) -> list[dict]:
    return paginate(
        f"{canvas_base_url}/api/v1/courses",
        canvas_access_token,
        params={"enrollment_type": "ta", "enrollment_state": "active", "per_page": 100},
    )


def find_student_enrollment(
    course_id: int, name: str, canvas_base_url: str, canvas_access_token: str,
) -> dict | None:
    enrollments = paginate(
        f"{canvas_base_url}/api/v1/courses/{course_id}/enrollments",
        canvas_access_token,
        params={"type[]": "StudentEnrollment", "state[]": "active", "per_page": 100},
    )
    name_lower = name.strip().lower()
    matches = [e for e in enrollments if name_lower in e.get("user", {}).get("name", "").lower()]
    return matches[0] if matches else None


def fetch_assignments(
    course_id: int, canvas_base_url: str, canvas_access_token: str,
) -> dict[int, dict]:
    assignments = paginate(
        f"{canvas_base_url}/api/v1/courses/{course_id}/assignments",
        canvas_access_token,
        params={"per_page": 100, "order_by": "due_at"},
    )
    return {a["id"]: a for a in assignments}


def fetch_submissions(
    course_id: int, user_id: int, canvas_base_url: str, canvas_access_token: str,
) -> list[dict]:
    return paginate(
        f"{canvas_base_url}/api/v1/courses/{course_id}/students/submissions",
        canvas_access_token,
        params={"student_ids[]": user_id, "per_page": 100},
    )


def fetch_conversations(
    user_id: int, canvas_base_url: str, canvas_access_token: str,
) -> list[dict]:
    sess          = _session(canvas_access_token)
    conversations = paginate(
        f"{canvas_base_url}/api/v1/conversations",
        canvas_access_token,
        params={"filter[]": f"user_{user_id}", "per_page": 50},
    )
    result = []
    for conv in conversations:
        messages = []
        try:
            resp = sess.get(
                f"{canvas_base_url}/api/v1/conversations/{conv['id']}",
                timeout=_REQUEST_TIMEOUT,
            )
            if resp.status_code == 200:
                for msg in resp.json().get("messages", []):
                    messages.append({
                        "author":  msg.get("author", {}).get("name") or str(msg.get("author_id", "Unknown")),
                        "sent_at": _fmt_date(msg.get("created_at")),
                        "body":    (msg.get("body") or "").strip(),
                    })
        except Exception:
            pass
        result.append({
            "subject":  conv.get("subject") or "(no subject)",
            "last_at":  _fmt_date(conv.get("last_message_at")),
            "messages": messages,
        })
    return result


def fetch_student_canvas_data(
    course_id: int, enrollment: dict, assignment_map: dict[int, dict],
    canvas_base_url: str, canvas_access_token: str,
) -> dict:
    user_id         = enrollment["user_id"]
    submissions_raw = fetch_submissions(course_id, user_id, canvas_base_url, canvas_access_token)
    conversations   = fetch_conversations(user_id, canvas_base_url, canvas_access_token)
    grades          = enrollment.get("grades", {})

    records = []
    for sub in submissions_raw:
        aid  = sub.get("assignment_id")
        asgn = assignment_map.get(aid, {})
        records.append({
            "assignment":     asgn.get("name", f"Assignment {aid}"),
            "due_at":         _fmt_date(asgn.get("due_at")),
            "points_possible": asgn.get("points_possible"),
            "score":          sub.get("score"),
            "grade":          sub.get("grade"),
            "late":           sub.get("late", False),
            "missing":        sub.get("missing", False),
            "seconds_late":   sub.get("seconds_late", 0),
            "status":         sub.get("workflow_state", ""),
        })

    return {
        "enrollment": {
            "user_id":     user_id,
            "name":        enrollment.get("user", {}).get("name", ""),
            "sis_user_id": enrollment.get("user", {}).get("sis_user_id"),
            "grades": {
                "current_score": grades.get("current_score"),
                "current_grade": grades.get("current_grade"),
                "final_score":   grades.get("final_score"),
                "final_grade":   grades.get("final_grade"),
            },
        },
        "submissions": {
            "total":        len(records),
            "late_count":   sum(1 for r in records if r["late"]),
            "missing_count": sum(1 for r in records if r["missing"]),
            "graded_count": sum(1 for r in records if r["status"] == "graded"),
            "submissions":  records,
        },
        "conversations": conversations,
    }


def fetch_all_submissions_batched(
    course_id: int, canvas_base_url: str, canvas_access_token: str,
) -> dict[int, list[dict]]:
    raw = paginate(
        f"{canvas_base_url}/api/v1/courses/{course_id}/students/submissions",
        canvas_access_token,
        params={"student_ids[]": "all", "grouped": "true", "per_page": 100},
    )
    grouped: dict[int, list[dict]] = {}
    for item in raw:
        if "submissions" in item:
            uid = item.get("user_id")
            if uid: grouped[int(uid)] = item["submissions"]
        elif "user_id" in item:
            uid = item["user_id"]
            grouped.setdefault(int(uid), []).append(item)
    return grouped


def fetch_course_conversations_batched(
    course_id: int, canvas_base_url: str, canvas_access_token: str,
) -> dict[int, list[dict]]:
    sess = _session(canvas_access_token)
    raw  = paginate(
        f"{canvas_base_url}/api/v1/conversations",
        canvas_access_token,
        params={"filter[]": f"course_{course_id}", "per_page": 100},
    )
    grouped: dict[int, list[dict]] = {}
    for conv in raw:
        messages = []
        try:
            resp = sess.get(
                f"{canvas_base_url}/api/v1/conversations/{conv['id']}",
                timeout=_REQUEST_TIMEOUT,
            )
            if resp.status_code == 200:
                for msg in resp.json().get("messages", []):
                    messages.append({
                        "author":  msg.get("author", {}).get("name") or str(msg.get("author_id", "Unknown")),
                        "sent_at": _fmt_date(msg.get("created_at")),
                        "body":    (msg.get("body") or "").strip(),
                    })
        except Exception:
            pass
        conv_record = {
            "subject":  conv.get("subject") or "(no subject)",
            "last_at":  _fmt_date(conv.get("last_message_at")),
            "messages": messages,
        }
        for p in conv.get("participants", []):
            uid = p.get("id")
            if uid: grouped.setdefault(int(uid), []).append(conv_record)
    return grouped
