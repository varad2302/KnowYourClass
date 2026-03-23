import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Edit3 } from "lucide-react";

const SNIPPETS = {
  "Summary only": '{\n  "summary": "Manually patched summary text."\n}',
  "Name update":  '{\n  "student_name": "Updated Name"\n}',
};

export default function PatchPanel({ courseId, userId }) {
  const [cid, setCid]           = useState(courseId || "");
  const [uid, setUid]           = useState(userId || "");
  const [body, setBody]         = useState(SNIPPETS["Summary only"]);
  const [bodyError, setBodyError] = useState("");
  const [status, setStatus]     = useState("idle");
  const [result, setResult]     = useState(null);

  const inputStyle = {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#e8eaf6",
    outline: "none",
  };

  const run = async () => {
    let parsed;
    try { parsed = JSON.parse(body); setBodyError(""); }
    catch { setBodyError("Invalid JSON."); return; }
    setStatus("loading"); setResult(null);
    try {
      const res = await api.patchCache(uid, cid, parsed);
      setStatus("success");
      setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "PATCH", url: `/students/${uid}/cache?course_id=${cid}` });
    } catch (e) {
      setStatus("error");
      setResult({ status: e.response?.status || 0, error: e.response?.data || { message: e.message }, method: "PATCH", url: `/students/${uid}/cache?course_id=${cid}` });
    }
  };

  return (
    <div className="p-8" style={{ maxWidth: "640px" }}>
      <div className="flex items-center gap-3 mb-1">
        <Edit3 size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">Patch Cache Record</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.38)" }}>
        Partial update — only provided fields are changed. Hash is recomputed server-side if canvas_data is included.
      </p>

      <div className="flex flex-wrap gap-3 mb-4">
        <input value={uid} onChange={(e) => setUid(e.target.value)} placeholder="User ID"
          className="px-4 py-2.5 rounded-lg text-sm font-mono" style={{ ...inputStyle, width: "140px" }} />
        <input value={cid} onChange={(e) => setCid(e.target.value)} placeholder="Course ID"
          className="px-4 py-2.5 rounded-lg text-sm font-mono" style={{ ...inputStyle, width: "140px" }} />
      </div>

      <div className="flex gap-2 mb-4 flex-wrap items-center">
        <span className="text-xs" style={{ color: "rgba(255,255,255,0.28)" }}>Templates:</span>
        {Object.entries(SNIPPETS).map(([label, val]) => (
          <button
            key={label}
            onClick={() => { setBody(val); setBodyError(""); }}
            className="text-xs px-3 py-1.5 rounded-lg transition-colors"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)" }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.35)" }}>
            Body (JSON)
          </label>
          {bodyError && <span className="text-xs" style={{ color: "#f87171" }}>{bodyError}</span>}
        </div>
        <textarea
          value={body}
          onChange={(e) => { setBody(e.target.value); setBodyError(""); }}
          rows={10}
          spellCheck={false}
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
          disabled={status === "loading" || !uid || !cid}
          className="px-5 py-2.5 rounded-lg text-white text-sm font-medium"
          style={{ background: "#f59e0b", opacity: status === "loading" || !uid || !cid ? 0.5 : 1 }}
        >
          PATCH /students/{uid || "<id>"}/cache
        </button>
        {status === "loading" && <LoadingSpinner label="Patching…" />}
      </div>

      <ResponseViewer result={result} />
    </div>
  );
}
