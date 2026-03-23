import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Search, Database, RefreshCw } from "lucide-react";

const TABS = [
  { id: "summary",      icon: Search,    label: "By Name (Live)"  },
  { id: "byId",         icon: Database,  label: "By ID (Cache)"   },
  { id: "forceRefresh", icon: RefreshCw, label: "Force Refresh"   },
];

export default function SummaryPanel({ courseId, studentName, userId }) {
  const [mode, setMode]     = useState("summary");
  const [status, setStatus] = useState("idle");
  const [result, setResult] = useState(null);
  const [name, setName]     = useState(studentName || "");
  const [cid, setCid]       = useState(courseId || "");
  const [uid, setUid]       = useState(userId || "");

  const run = async () => {
    setStatus("loading"); setResult(null);
    try {
      let res;
      if (mode === "summary") {
        res = await api.getSummary(name, cid);
        setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "GET", url: `/students/summary?name=${name}&course_id=${cid}` });
      } else {
        const force = mode === "forceRefresh";
        res = await api.getStudent(uid, cid, force);
        setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "GET", url: `/students/${uid}?course_id=${cid}${force ? "&force_refresh=true" : ""}` });
      }
      setStatus("success");
    } catch (e) {
      setStatus("error");
      setResult({ status: e.response?.status || 0, error: e.response?.data || { message: e.message }, method: "GET", url: "—" });
    }
  };

  const inputStyle = {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#e8eaf6",
    outline: "none",
  };

  const sourceColors = {
    cache:     { bg: "rgba(16,185,129,0.1)",  color: "#34d399", border: "rgba(16,185,129,0.25)" },
    refreshed: { bg: "rgba(251,191,36,0.1)",  color: "#fbbf24", border: "rgba(251,191,36,0.25)" },
    live:      { bg: "rgba(167,139,250,0.1)", color: "#c084fc", border: "rgba(167,139,250,0.25)" },
  };

  const src = result?.data?.source;
  const sc  = src ? (sourceColors[src] || sourceColors.live) : null;

  return (
    <div className="p-8" style={{ maxWidth: "640px" }}>
      <div className="flex items-center gap-3 mb-1">
        <Search size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">Get Summary</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.38)" }}>
        Three ways to fetch a student summary — each hits a different layer of the pipeline.
      </p>

      {/* Tab switcher */}
      <div
        className="flex gap-1 mb-6 p-1 rounded-lg w-fit"
        style={{ background: "rgba(255,255,255,0.05)" }}
      >
        {TABS.map(({ id, icon: Icon, label }) => {
          const isActive = mode === id;
          return (
            <button
              key={id}
              onClick={() => { setMode(id); setResult(null); setStatus("idle"); }}
              className="flex items-center gap-2 px-4 py-2 rounded-md text-sm transition-all"
              style={{
                background: isActive ? "#4f6ef7" : "transparent",
                color:      isActive ? "#fff" : "rgba(255,255,255,0.42)",
                fontWeight: isActive ? "500" : "400",
                boxShadow:  isActive ? "0 4px 14px rgba(79,110,247,0.25)" : "none",
              }}
            >
              <Icon size={13} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Inputs */}
      <div className="flex flex-wrap gap-3 mb-6">
        {mode === "summary" ? (
          <>
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Student name"
              className="px-4 py-2.5 rounded-lg text-sm flex-1"
              style={{ ...inputStyle, minWidth: "160px" }} />
            <input value={cid} onChange={(e) => setCid(e.target.value)}
              placeholder="Course ID"
              className="px-4 py-2.5 rounded-lg text-sm font-mono"
              style={{ ...inputStyle, width: "140px" }} />
          </>
        ) : (
          <>
            <input value={uid} onChange={(e) => setUid(e.target.value)}
              placeholder="User ID"
              className="px-4 py-2.5 rounded-lg text-sm font-mono"
              style={{ ...inputStyle, width: "140px" }} />
            <input value={cid} onChange={(e) => setCid(e.target.value)}
              placeholder="Course ID"
              className="px-4 py-2.5 rounded-lg text-sm font-mono"
              style={{ ...inputStyle, width: "140px" }} />
          </>
        )}
        <button
          onClick={run}
          disabled={status === "loading" || (mode === "summary" ? !name || !cid : !uid || !cid)}
          className="px-5 py-2.5 rounded-lg text-white text-sm font-medium"
          style={{ background: "#4f6ef7", opacity: status === "loading" ? 0.5 : 1 }}
        >
          Send Request
        </button>
        {status === "loading" && <LoadingSpinner label={mode === "summary" ? "Fetching from Canvas…" : "Loading…"} />}
      </div>

      {/* Source badge */}
      {sc && (
        <div
          className="inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full mb-4 font-medium"
          style={{ background: sc.bg, color: sc.color, border: `1px solid ${sc.border}` }}
        >
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: "currentColor", display: "inline-block" }} />
          source: {src}
        </div>
      )}

      {/* Summary text preview */}
      {result?.data?.summary && (
        <div
          className="mb-4 p-4 rounded-xl"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <p className="text-xs uppercase tracking-wider mb-2" style={{ color: "rgba(255,255,255,0.28)" }}>
            Summary Preview
          </p>
          <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed" style={{ color: "rgba(255,255,255,0.65)" }}>
            {result.data.summary}
          </pre>
        </div>
      )}

      <ResponseViewer result={result} />
    </div>
  );
}
