import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Zap } from "lucide-react";

export default function HealthPanel() {
  const [status, setStatus] = useState("idle");
  const [result, setResult] = useState(null);

  const run = async (endpoint) => {
    setStatus("loading");
    setResult(null);
    try {
      const res = endpoint === "health" ? await api.health() : await api.root();
      setStatus("success");
      setResult({
        status: res.status,
        data: res.data,
        durationMs: res.durationMs,
        method: "GET",
        url: endpoint === "health" ? "/health" : "/",
      });
    } catch (e) {
      setStatus("error");
      setResult({
        status: e.response?.status || 0,
        error:  e.response?.data   || { message: e.message },
        durationMs: e.durationMs,
        method: "GET",
        url: endpoint === "health" ? "/health" : "/",
      });
    }
  };

  return (
    <div className="p-8" style={{ maxWidth: "640px" }}>
      <div className="flex items-center gap-3 mb-1">
        <Zap size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">Server Health</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.38)" }}>
        Verify the FastAPI backend is reachable before running other tests.
      </p>

      <div className="flex gap-3 items-center">
        <button
          onClick={() => run("health")}
          disabled={status === "loading"}
          className="px-5 py-2.5 rounded-lg text-white text-sm font-medium transition-colors"
          style={{ background: "#4f6ef7", opacity: status === "loading" ? 0.5 : 1, cursor: status === "loading" ? "not-allowed" : "pointer" }}
        >
          GET /health
        </button>
        <button
          onClick={() => run("root")}
          disabled={status === "loading"}
          className="px-5 py-2.5 rounded-lg text-sm transition-colors"
          style={{
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "rgba(255,255,255,0.7)",
            opacity: status === "loading" ? 0.5 : 1,
          }}
        >
          GET /
        </button>
        {status === "loading" && <LoadingSpinner label="Pinging server…" />}
      </div>

      <ResponseViewer result={result} />
    </div>
  );
}
