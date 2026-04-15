import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Search, Database, RefreshCw } from "lucide-react";

const TABS = [
  { id: "summary", icon: Search, label: "By Name (Live)" },
  { id: "byId", icon: Database, label: "By ID (Cache)" },
  { id: "forceRefresh", icon: RefreshCw, label: "Force Refresh" },
];

export default function SummaryPanel({ courseId, studentName, userId }) {
  const [mode, setMode] = useState("summary");
  const [status, setStatus] = useState("idle");
  const [result, setResult] = useState(null);
  const [name, setName] = useState(studentName || "");
  const [cid, setCid] = useState(courseId || "");
  const [uid, setUid] = useState(userId || "");
  const [qStatus, setQStatus] = useState("idle");
  const [qResult, setQResult] = useState(null);
  const [metricsStatus, setMetricsStatus] = useState("idle");
  const [metrics, setMetrics] = useState(null);
  const [viewType, setViewType] = useState("detailed");
  const [llmProvider, setLlmProvider] = useState("cohere");
  const [evalStatus, setEvalStatus] = useState("idle");
  const [evalDifficulty, setEvalDifficulty] = useState(null);

  const generateQuestion = async () => {
    if (!result?.data?.user_id || !cid) return;
    setQStatus("loading");
    setQResult(null);
    setMetricsStatus("idle");
    setMetrics(null);
    setEvalStatus("idle");
    setEvalDifficulty(null);
    try {
      const res = await api.generateQuestion(result.data.user_id, cid, llmProvider);
      setQResult(res.data.question);
      setQStatus("success");

      setMetricsStatus("loading");
      api.getQuestionMetrics(result.data.user_id, cid, res.data.question)
        .then(mRes => {
          setMetrics(mRes.data.relevance_scores);
          setMetricsStatus("success");
        })
        .catch(err => {
          console.error("Metrics calc error:", err);
          setMetricsStatus("error");
        });
    } catch (e) {
      setQStatus("error");
      setQResult(e.response?.data?.detail || "Failed to generate question.");
    }
  };

  const evaluateGeneratedQuestion = async () => {
    if (!result?.data?.user_id || !cid || !qResult) return;
    setEvalStatus("loading");
    setEvalDifficulty(null);
    try {
      const res = await api.evaluateQuestion(result.data.user_id, cid, qResult);
      setEvalDifficulty(res.data.difficulty);
      setEvalStatus("success");
    } catch (e) {
      setEvalStatus("error");
      console.error("Evaluation error:", e);
    }
  };

  const run = async (type = viewType) => {
    setStatus("loading"); setResult(null);
    try {
      let res;
      if (mode === "summary" || mode === "forceRefresh") {
        const force = mode === "forceRefresh";
        res = await api.getSummary(name, cid, type, force, llmProvider);
        setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "GET", url: `/students/summary?name=${name}&course_id=${cid}&type=${type}&force_refresh=${force}&llm_provider=${llmProvider}` });
      } else {
        res = await api.getStudent(uid, cid, false, type, llmProvider);
        setResult({ status: res.status, data: res.data, durationMs: res.durationMs, method: "GET", url: `/students/${uid}?course_id=${cid}&type=${type}&llm_provider=${llmProvider}` });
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
    cache: { bg: "rgba(16,185,129,0.1)", color: "#34d399", border: "rgba(16,185,129,0.25)" },
    refreshed: { bg: "rgba(251,191,36,0.1)", color: "#fbbf24", border: "rgba(251,191,36,0.25)" },
    live: { bg: "rgba(167,139,250,0.1)", color: "#c084fc", border: "rgba(167,139,250,0.25)" },
  };

  const src = result?.data?.source;
  const sc = src ? (sourceColors[src] || sourceColors.live) : null;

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
                color: isActive ? "#fff" : "rgba(255,255,255,0.42)",
                fontWeight: isActive ? "500" : "400",
                boxShadow: isActive ? "0 4px 14px rgba(79,110,247,0.25)" : "none",
              }}
            >
              <Icon size={13} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Inputs */}
      <div className="flex flex-wrap gap-3 mb-6 items-center">
        {mode === "byId" ? (
          <>
            <input value={uid} onChange={(e) => setUid(e.target.value)}
              placeholder="User ID"
              className="px-4 py-2.5 rounded-lg text-sm font-mono flex-1"
              style={{ ...inputStyle, minWidth: "160px" }} />
            <input value={cid} onChange={(e) => setCid(e.target.value)}
              placeholder="Course ID"
              className="px-4 py-2.5 rounded-lg text-sm font-mono"
              style={{ ...inputStyle, width: "140px" }} />
          </>
        ) : (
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
        )}
        <div className="flex flex-row gap-3 whitespace-nowrap items-center">
          <select
            value={llmProvider}
            onChange={(e) => setLlmProvider(e.target.value)}
            className="px-3 py-2.5 rounded-lg text-sm font-medium transition cursor-pointer"
            style={{ ...inputStyle, minWidth: "160px" }}
          >
            <option value="cohere">Cohere &middot; Command R+</option>
            <option value="azure">Azure &middot; GPT-4o</option>
            <option value="gemini">Google &middot; Gemini 1.5</option>
          </select>
          <button
            onClick={() => { setViewType("detailed"); run("detailed"); }}
            disabled={status === "loading" || (mode === "byId" ? !uid || !cid : !name || !cid)}
            className="px-5 py-2.5 rounded-lg text-sm font-medium transition"
            style={{
              background: "rgba(249, 115, 22, 0.15)",
              color: "#f97316",
              border: "1px solid rgba(249, 115, 22, 0.4)",
              opacity: status === "loading" ? 0.5 : 1
            }}
          >
            Full Summary
          </button>
          <button
            onClick={() => { setViewType("concise"); run("concise"); }}
            disabled={status === "loading" || (mode === "byId" ? !uid || !cid : !name || !cid)}
            className="px-5 py-2.5 rounded-lg text-sm font-medium transition"
            style={{
              background: "rgba(16, 185, 129, 0.15)",
              color: "#10b981",
              border: "1px solid rgba(16, 185, 129, 0.4)",
              opacity: status === "loading" ? 0.5 : 1
            }}
          >
            Concise Summary
          </button>
        </div>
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
      {(viewType === "detailed" ? result?.data?.summary : result?.data?.concise_summary) && (
        <div
          className="mb-4 p-4 rounded-xl"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
        >
          <p className="text-xs uppercase tracking-wider mb-2" style={{ color: "rgba(255,255,255,0.28)" }}>
            {viewType === "detailed" ? "Detailed Summary Preview" : "Concise Smartwatch Summary"}
          </p>
          <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed" style={{ color: "rgba(255,255,255,0.65)" }}>
            {viewType === "detailed" ? result.data.summary : result.data.concise_summary}
          </pre>
        </div>
      )}

      {/* Suggested Question Generator */}
      {result?.data?.summary && (
        <div
          className="mb-4 p-4 rounded-xl"
          style={{ background: "rgba(79, 110, 247, 0.05)", border: "1px solid rgba(79, 110, 247, 0.2)" }}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "#7b96f9" }}>
              Suggested Question
            </p>
            <button
              onClick={generateQuestion}
              disabled={qStatus === "loading"}
              className="px-3 py-1.5 rounded text-xs font-medium transition-colors"
              style={{
                background: "#4f6ef7",
                color: "#fff",
                opacity: qStatus === "loading" ? 0.6 : 1
              }}
            >
              {qStatus === "loading" ? "Generating..." : "Generate Question"}
            </button>
          </div>

          {qResult && qStatus === "success" && (
            <div className="mt-4 p-3 rounded" style={{ background: "rgba(0,0,0,0.2)" }}>
              <div className="flex items-start justify-between gap-4 mb-2">
                <p className="text-sm leading-relaxed text-gray-200 whitespace-pre-wrap flex-1">{qResult}</p>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  {!evalDifficulty ? (
                    <button
                      onClick={evaluateGeneratedQuestion}
                      disabled={evalStatus === "loading"}
                      className="px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap"
                      style={{
                        background: "rgba(16, 185, 129, 0.2)",
                        color: "#34d399",
                        border: "1px solid rgba(16, 185, 129, 0.4)",
                        opacity: evalStatus === "loading" ? 0.6 : 1
                      }}
                    >
                      {evalStatus === "loading" ? "Evaluating..." : "Evaluate"}
                    </button>
                  ) : (
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-[10px] uppercase tracking-widest text-gray-500 font-semibold">Difficulty</span>
                      <span
                        className="px-3 py-1 text-xs font-bold rounded border"
                        style={{
                          background: evalDifficulty === "Easy" ? "rgba(16, 185, 129, 0.15)" : evalDifficulty === "Medium" ? "rgba(245, 158, 11, 0.15)" : "rgba(239, 68, 68, 0.15)",
                          color: evalDifficulty === "Easy" ? "#34d399" : evalDifficulty === "Medium" ? "#fbbf24" : "#f87171",
                          borderColor: evalDifficulty === "Easy" ? "rgba(16, 185, 129, 0.4)" : evalDifficulty === "Medium" ? "rgba(245, 158, 11, 0.4)" : "rgba(239, 68, 68, 0.4)"
                        }}
                      >
                        {evalDifficulty}
                      </span>
                    </div>
                  )}
                  {evalStatus === "error" && <span className="text-[10px] text-red-500">Eval failed</span>}
                </div>
              </div>

              {metricsStatus !== "idle" && (
                <div className="mt-5 pt-4 border-t border-gray-700/50">
                  <p className="text-xs font-semibold mb-3 text-gray-400 uppercase tracking-widest">Document Relevance</p>

                  {metricsStatus === "loading" && (
                    <div className="flex items-center gap-2 mb-2">
                      <LoadingSpinner label="Calculating relevance via local embeddings..." />
                    </div>
                  )}
                  {metricsStatus === "error" && <p className="text-xs text-red-400">Failed to calculate relevance scores.</p>}

                  {metricsStatus === "success" && metrics && metrics.length === 0 && (
                    <p className="text-xs text-gray-500">No documents found to calculate relevance.</p>
                  )}
                  {metricsStatus === "success" && metrics && metrics.length > 0 && (
                    <div className="flex flex-col gap-3">
                      {metrics.map(m => (
                        <div key={m.document_id} className="text-xs text-gray-300">
                          <div className="flex justify-between mb-1">
                            <span className="truncate max-w-[80%] font-medium">{m.filename}</span>
                            <span className="text-gray-400 font-mono">{(m.score * 100).toFixed(1)}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-gray-800 rounded overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded transition-all duration-1000 ease-out"
                              style={{ width: `${Math.max(1, m.score * 100)}%`, background: `hsl(${m.score * 120}, 80%, 60%)` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {qStatus === "error" && (
            <div className="mt-4 p-3 rounded bg-red-900/30 border border-red-500/50 text-red-300 text-sm">
              {qResult}
            </div>
          )}
        </div>
      )}

      <ResponseViewer result={result} />
    </div>
  );
}
