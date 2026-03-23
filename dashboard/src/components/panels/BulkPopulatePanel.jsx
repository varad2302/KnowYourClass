import { useState, useRef } from "react";
import { api } from "../../api/client";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Zap, Database, CheckCircle, XCircle, ChevronDown, ChevronUp, Square } from "lucide-react";

export default function BulkPopulatePanel({ courseId }) {
  const [cid, setCid]               = useState(courseId || "");
  const [mode, setMode]             = useState(null);      // "sequential" | "batched"
  const [status, setStatus]         = useState("idle");
  const [progress, setProgress]     = useState(0);
  const [total, setTotal]           = useState(0);
  const [completed, setCompleted]   = useState(0);
  const [succeeded, setSucceeded]   = useState(0);
  const [failed, setFailed]         = useState(0);
  const [statusMsg, setStatusMsg]   = useState("");
  const [estimated, setEstimated]   = useState("");
  const [log, setLog]               = useState([]);
  const [showLog, setShowLog]       = useState(false);
  const [doneResult, setDoneResult] = useState(null);
  const logRef = useRef(null);
  const runIdRef = useRef(null);

  const appendLog = (entry) =>
    setLog((prev) => [entry, ...prev].slice(0, 200));

  const onProgress = (event) => {
  if (event.type === "status") {
    if (event.run_id) runIdRef.current = event.run_id;   // ← capture run_id
    setStatusMsg(event.message);
    if (event.total)     setTotal(event.total);
    if (event.estimated) setEstimated(event.estimated);
  }
  if (event.type === "progress") {
    setCompleted(event.completed);
    setTotal(event.total);
    setProgress(event.progress);
    if (event.latest.status === "ok")    setSucceeded((s) => s + 1);
    if (event.latest.status === "error") setFailed((f) => f + 1);
    appendLog(event.latest);
    setStatusMsg(`Processing students… ${event.completed}/${event.total}`);
  }
  };

  const onDone = (event) => {
  const wasStopped = event.type === "stopped";
  setStatus(wasStopped ? "stopped" : "success");
  setDoneResult(event);
  setStatusMsg(event.message);
  if (!wasStopped) setProgress(100);
  runIdRef.current = null;
  };
  
  const stop = () => {
  if (!runIdRef.current) {
    // Fallback: no run_id captured yet — just update UI locally
    // (happens if stop is clicked before first SSE event arrives)
    setStatus("stopped");
    setStatusMsg("Stopped.");
    return;
  }
  // Give immediate visual feedback — don't wait for SSE round-trip
  setStatusMsg("Stop requested — draining in-flight records…");
  api.stopBulkPopulate(runIdRef.current);
  };

  const onError = (event) => {
    setStatus("error");
    setStatusMsg(event.message || "Unknown error");
  };

  const reset = () => {
    setStatus("loading"); setProgress(0); setTotal(0);
    setCompleted(0); setSucceeded(0); setFailed(0);
    setLog([]); setDoneResult(null); setStatusMsg("Connecting…");
    setEstimated("");
  };

  const runSequential = () => {
    if (!cid) return;
    reset(); setMode("sequential");
    api.bulkPopulate(cid, onProgress, onDone, onError);
  };

  const runBatched = () => {
    if (!cid) return;
    reset(); setMode("batched");
    api.bulkPopulateBatched(cid, onProgress, onDone, onError);
  };

  const isRunning  = status === "loading";
  
  const inputStyle = {
    background: "rgba(255,255,255,0.05)",
    border:     "1px solid rgba(255,255,255,0.1)",
    color:      "#e8eaf6",
    outline:    "none",
  };

  const ModeBadge = ({ m }) => {
    const isActive = mode === m;
    const label    = m === "batched" ? "Batched" : "Sequential";
    const color    = m === "batched" ? "#a78bfa" : "#7b96f9";
    return isActive ? (
      <span
        className="px-2 py-0.5 rounded text-xs font-medium"
        style={{ background: `${color}22`, color }}
      >
        {label}
      </span>
    ) : null;
  };
  
  return (
    <div className="p-8" style={{ maxWidth: "720px" }}>
      {/* Header */}
      <div className="flex items-center gap-3 mb-1">
        <Zap size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">Bulk Populate Cache</h2>
        <StatusBadge status={status} />
        <ModeBadge m={mode} />
      </div>
      <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.38)" }}>
        Fetches all active students for a course, generates Cohere summaries, and
        writes every record to the cache.
      </p>

      {/* Mode comparison */}
      <div
        className="grid grid-cols-2 gap-3 mb-6 p-4 rounded-xl text-xs"
        style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
      >
        <div>
          <p className="font-medium mb-1" style={{ color: "#7b96f9" }}>Sequential</p>
          <p style={{ color: "rgba(255,255,255,0.4)" }}>1 Canvas call per student</p>
          <p style={{ color: "rgba(255,255,255,0.4)" }}>Includes per-student conversations</p>
          <p style={{ color: "rgba(255,255,255,0.4)" }}>More Canvas API calls overall</p>
        </div>
        <div>
          <p className="font-medium mb-1" style={{ color: "#a78bfa" }}>Batched</p>
          <p style={{ color: "rgba(255,255,255,0.4)" }}>3 Canvas calls cover all students</p>
          <p style={{ color: "rgba(255,255,255,0.4)" }}>Conversations grouped by course</p>
          <p style={{ color: "rgba(255,255,255,0.4)" }}>Much faster Canvas phase</p>
        </div>
      </div>

      {/* Input + buttons */}
      <div className="flex flex-wrap gap-3 items-center mb-8">
        <input
          value={cid}
          onChange={(e) => setCid(e.target.value)}
          placeholder="Course ID"
          disabled={isRunning}
          className="px-4 py-2.5 rounded-lg text-sm font-mono"
          style={{ ...inputStyle, width: "160px", opacity: isRunning ? 0.5 : 1 }}
        />
        <button
          onClick={runSequential}
          disabled={isRunning || !cid}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-medium transition-colors"
          style={{
            background: isRunning ? "rgba(79,110,247,0.3)" : "#4f6ef7",
            cursor: isRunning || !cid ? "not-allowed" : "pointer",
          }}
        >
          <Zap size={13} />
          {isRunning && mode === "sequential" ? "Running…" : "Sequential"}
        </button>
        <button
          onClick={runBatched}
          disabled={isRunning || !cid}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-medium transition-colors"
          style={{
            background: isRunning ? "rgba(167,139,250,0.3)" : "#7c3aed",
            cursor: isRunning || !cid ? "not-allowed" : "pointer",
          }}
        >
          <Database size={13} />
          {isRunning && mode === "batched" ? "Running…" : "Batched"}
        </button>
        {isRunning && (
        <button
          onClick={stop}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-colors"
          style={{
            background: "rgba(239,68,68,0.15)",
            border:     "1px solid rgba(239,68,68,0.3)",
            color:      "#f87171",
            cursor:     "pointer",
            }}
        >
            <Square size={13} fill="#f87171" />
            Stop
        </button>
        )}

        {isRunning && <LoadingSpinner />}
      </div>

      {/* Progress section */}
      {status !== "idle" && (
        <div
          className="rounded-xl p-6 mb-6"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.65)" }}>
            {statusMsg}
          </p>

          {total > 0 && (
            <div className="mb-4">
              <div className="flex justify-between text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.35)" }}>
                <span>{completed} / {total} students</span>
                <span>{progress}%</span>
              </div>
              <div className="rounded-full overflow-hidden" style={{ height: "6px", background: "rgba(255,255,255,0.08)" }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${progress}%`,
                    background:
                      status === "error"   ? "#ef4444" :
                      status === "success" ? "#34d399" :
                      mode   === "batched" ? "linear-gradient(90deg,#7c3aed,#a855f7)" :
                                             "linear-gradient(90deg,#4f6ef7,#a855f7)",
                  }}
                />
              </div>
              {estimated && !doneResult && (
                <p className="text-xs mt-1.5" style={{ color: "rgba(255,255,255,0.28)" }}>
                  Est. {estimated} · Cohere rate limit: 15/min
                </p>
              )}
            </div>
          )}

          {(succeeded > 0 || failed > 0) && (
            <div className="flex gap-6 mt-3">
              <div className="flex items-center gap-2">
                <CheckCircle size={14} style={{ color: "#34d399" }} />
                <span className="text-sm" style={{ color: "#34d399" }}>{succeeded} succeeded</span>
              </div>
              <div className="flex items-center gap-2">
                <XCircle size={14} style={{ color: failed > 0 ? "#f87171" : "rgba(255,255,255,0.3)" }} />
                <span className="text-sm" style={{ color: failed > 0 ? "#f87171" : "rgba(255,255,255,0.3)" }}>
                  {failed} failed
                </span>
              </div>
            </div>
          )}

          {doneResult && (
            <div
              className="mt-4 px-4 py-3 rounded-lg flex items-center gap-3"
              style={{
                background: status === "stopped" ? "rgba(251,191,36,0.08)"
                          : failed > 0          ? "rgba(251,191,36,0.08)"
                          :                       "rgba(16,185,129,0.08)",
                border: `1px solid ${
                  status === "stopped" ? "rgba(251,191,36,0.3)"
                  : failed > 0         ? "rgba(251,191,36,0.2)"
                  :                      "rgba(16,185,129,0.2)"
                }`,
              }}
            >
              {status === "stopped"
                ? <Square size={15} style={{ color: "#fbbf24" }} />
                : <CheckCircle size={15} style={{ color: failed > 0 ? "#fbbf24" : "#34d399" }} />}
              <span className="text-sm font-medium"
                    style={{ color: status === "stopped" ? "#fbbf24"
                                  : failed > 0          ? "#fbbf24" : "#34d399" }}>
                {doneResult.message}
                {status === "stopped" && doneResult.cancelled > 0 &&
                  ` (${doneResult.cancelled} records dropped)`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Per-student log */}
      {log.length > 0 && (
        <div className="rounded-xl overflow-hidden" style={{ border: "1px solid rgba(255,255,255,0.07)" }}>
          <button
            onClick={() => setShowLog(!showLog)}
            className="w-full flex items-center justify-between px-4 py-3 text-sm"
            style={{
              background: "rgba(255,255,255,0.03)",
              color: "rgba(255,255,255,0.5)",
              borderBottom: showLog ? "1px solid rgba(255,255,255,0.07)" : "none",
            }}
          >
            <span>Student Log ({log.length} entries)</span>
            {showLog ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {showLog && (
            <div ref={logRef} style={{ maxHeight: "320px", overflowY: "auto", background: "#050810" }}>
              {log.map((entry, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                  style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                >
                  <div className="flex items-center gap-3">
                    {entry.status === "ok"
                      ? <CheckCircle size={12} style={{ color: "#34d399" }} />
                      : <XCircle    size={12} style={{ color: "#f87171" }} />}
                    <span style={{ color: "rgba(255,255,255,0.75)" }}>{entry.name}</span>
                    <span className="font-mono" style={{ color: "rgba(255,255,255,0.3)" }}>{entry.user_id}</span>
                  </div>
                  {entry.status === "error" && (
                    <span className="text-xs truncate ml-4" style={{ color: "#f87171", maxWidth: "280px" }}
                          title={entry.detail}>
                      {entry.detail}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
