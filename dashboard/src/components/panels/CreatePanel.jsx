import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Plus } from "lucide-react";

const makeTemplate = (courseId, userId, name) => ({
  course_id:    Number(courseId) || 0,
  student_name: name || "Test Student",
  sis_user_id:  null,
  canvas_data: {
    enrollment: {
      user_id: Number(userId) || 0,
      name:    name || "Test Student",
      grades: { current_score: 88.5, current_grade: "B+", final_score: 87.0, final_grade: "B+" },
    },
    submissions: {
      total: 2, late_count: 1, missing_count: 0, graded_count: 2,
      submissions: [
        { assignment: "Homework 1", due_at: "2026-02-01 23:59", points_possible: 100, score: 90, grade: "A-", late: false, missing: false, seconds_late: 0, status: "graded" },
        { assignment: "Midterm",    due_at: "2026-02-15 17:00", points_possible: 200, score: 172, grade: "B", late: true, missing: false, seconds_late: 7200, status: "graded" },
      ],
    },
    conversations: [],
  },
  summary: "1. PERFORMANCE SUMMARY\n• Current: B+ (88.5%)\n• 1 late submission\n\n2. CONVERSATION SUMMARY\n• None on record.\n\n3. TEACHER ACTION ITEMS\n• None.\n\n4. STUDENT ACTION ITEMS\n• Maintain performance.",
});

export default function CreatePanel({ courseId, userId, studentName }) {
  const [cid, setCid]           = useState(courseId || "");
  const [uid, setUid]           = useState(userId || "");
  const [name, setName]         = useState(studentName || "");
  const [body, setBody]         = useState("");
  const [bodyError, setBodyError] = useState("");
  const [status, setStatus]     = useState("idle");
  const [result, setResult]     = useState(null);

  const inputStyle = {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#e8eaf6",
    outline: "none",
  };

  const populateDefault = () => {
    setBody(JSON.stringify(makeTemplate(cid, uid, name), null, 2));
    setBodyError("");
  };

  const run = async () => {
    let parsed;
    try { parsed = JSON.parse(body); setBodyError(""); }
    catch { setBodyError("Invalid JSON — check syntax."); return; }
    setStatus("loading"); setResult(null);
    try {
      const res = await api.createCache(uid, parsed);
      setStatus("success");
      setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "POST", url: `/students/${uid}/cache` });
    } catch (e) {
      setStatus("error");
      setResult({ status: e.response?.status || 0, error: e.response?.data || { message: e.message }, method: "POST", url: `/students/${uid}/cache` });
    }
  };

  return (
    <div className="p-8" style={{ maxWidth: "640px" }}>
      <div className="flex items-center gap-3 mb-1">
        <Plus size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">Create / Upsert Cache Entry</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.38)" }}>
        POST a full student record to the cache. Hash is computed server-side — do not include it in the body.
      </p>

      <div className="flex flex-wrap gap-3 mb-4">
        <input value={uid} onChange={(e) => setUid(e.target.value)} placeholder="User ID"
          className="px-4 py-2.5 rounded-lg text-sm font-mono" style={{ ...inputStyle, width: "140px" }} />
        <input value={cid} onChange={(e) => setCid(e.target.value)} placeholder="Course ID"
          className="px-4 py-2.5 rounded-lg text-sm font-mono" style={{ ...inputStyle, width: "140px" }} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Student name"
          className="px-4 py-2.5 rounded-lg text-sm flex-1" style={{ ...inputStyle, minWidth: "140px" }} />
        <button
          onClick={populateDefault}
          className="px-4 py-2.5 rounded-lg text-sm transition-colors"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.7)" }}
        >
          Use Template
        </button>
      </div>

      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.35)" }}>
            Request Body (JSON)
          </label>
          {bodyError && <span className="text-xs" style={{ color: "#f87171" }}>{bodyError}</span>}
        </div>
        <textarea
          value={body}
          onChange={(e) => { setBody(e.target.value); setBodyError(""); }}
          rows={14}
          spellCheck={false}
          placeholder='Click "Use Template" to populate…'
          className="w-full px-4 py-3 rounded-xl font-mono text-xs leading-relaxed resize-y"
          style={{
            background: "#050810",
            border: bodyError ? "1px solid rgba(239,68,68,0.5)" : "1px solid rgba(255,255,255,0.08)",
            color: "rgba(255,255,255,0.7)",
            outline: "none",
          }}
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={run}
          disabled={status === "loading" || !uid || !body}
          className="px-5 py-2.5 rounded-lg text-white text-sm font-medium"
          style={{ background: "#4f6ef7", opacity: status === "loading" || !uid || !body ? 0.5 : 1 }}
        >
          POST /students/{uid || "<id>"}/cache
        </button>
        {status === "loading" && <LoadingSpinner label="Writing to cache…" />}
      </div>

      <ResponseViewer result={result} />
    </div>
  );
}
