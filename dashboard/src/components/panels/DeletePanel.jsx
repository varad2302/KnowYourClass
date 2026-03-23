import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Trash2, AlertTriangle } from "lucide-react";

export default function DeletePanel({ courseId, userId }) {
  const [cid, setCid]           = useState(courseId || "");
  const [uid, setUid]           = useState(userId || "");
  const [confirmed, setConfirmed] = useState(false);
  const [status, setStatus]     = useState("idle");
  const [result, setResult]     = useState(null);

  const inputStyle = {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#e8eaf6",
    outline: "none",
  };

  const run = async () => {
    setStatus("loading"); setResult(null);
    try {
      const res = await api.deleteCache(uid, cid);
      setStatus("success"); setConfirmed(false);
      setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "DELETE", url: `/students/${uid}/cache?course_id=${cid}` });
    } catch (e) {
      setStatus("error"); setConfirmed(false);
      setResult({ status: e.response?.status || 0, error: e.response?.data || { message: e.message }, method: "DELETE", url: `/students/${uid}/cache?course_id=${cid}` });
    }
  };

  return (
    <div className="p-8" style={{ maxWidth: "640px" }}>
      <div className="flex items-center gap-3 mb-1">
        <Trash2 size={18} style={{ color: "#f87171" }} />
        <h2 className="text-lg font-semibold">Delete Cache Entry</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.38)" }}>
        Permanently removes a student's cache record. The next summary request will trigger a full Canvas fetch + Cohere generation.
      </p>

      <div className="flex flex-wrap gap-3 mb-6">
        <input
          value={uid}
          onChange={(e) => { setUid(e.target.value); setConfirmed(false); }}
          placeholder="User ID"
          className="px-4 py-2.5 rounded-lg text-sm font-mono"
          style={{ ...inputStyle, width: "140px" }}
        />
        <input
          value={cid}
          onChange={(e) => { setCid(e.target.value); setConfirmed(false); }}
          placeholder="Course ID"
          className="px-4 py-2.5 rounded-lg text-sm font-mono"
          style={{ ...inputStyle, width: "140px" }}
        />
      </div>

      {/* Confirmation step */}
      {uid && cid && !confirmed && status !== "success" && (
        <div
          className="mb-6 p-4 rounded-xl flex items-start gap-3"
          style={{ background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.18)" }}
        >
          <AlertTriangle size={16} style={{ color: "#f87171", marginTop: "2px", flexShrink: 0 }} />
          <div>
            <p className="text-sm font-medium" style={{ color: "#fca5a5" }}>Confirm deletion</p>
            <p className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.38)" }}>
              This will permanently delete the cache entry for user{" "}
              <span className="font-mono" style={{ color: "rgba(255,255,255,0.65)" }}>{uid}</span>{" "}
              in course{" "}
              <span className="font-mono" style={{ color: "rgba(255,255,255,0.65)" }}>{cid}</span>.
            </p>
            <button
              onClick={() => setConfirmed(true)}
              className="mt-3 px-4 py-2 rounded-lg text-xs font-medium transition-colors"
              style={{ background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5" }}
            >
              Yes, delete this record
            </button>
          </div>
        </div>
      )}

      {confirmed && (
        <div className="flex items-center gap-3 mb-4">
          <button
            onClick={run}
            disabled={status === "loading"}
            className="px-5 py-2.5 rounded-lg text-white text-sm font-medium"
            style={{ background: "#ef4444", opacity: status === "loading" ? 0.5 : 1 }}
          >
            DELETE /students/{uid}/cache
          </button>
          <button
            onClick={() => setConfirmed(false)}
            className="px-4 py-2.5 rounded-lg text-sm"
            style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)" }}
          >
            Cancel
          </button>
          {status === "loading" && <LoadingSpinner label="Deleting…" />}
        </div>
      )}

      <ResponseViewer result={result} />
    </div>
  );
}
