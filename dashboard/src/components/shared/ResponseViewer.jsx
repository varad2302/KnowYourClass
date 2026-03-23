import { useState } from "react";
import { Copy, Check, ChevronDown, ChevronRight } from "lucide-react";

function highlight(json) {
  return json
    .replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(?=\s*:))/g, '<span class="json-key">$1</span>')
    .replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*")/g,          '<span class="json-string">$1</span>')
    .replace(/\b(-?\d+\.?\d*([eE][+-]?\d+)?)\b/g,                 '<span class="json-number">$1</span>')
    .replace(/\b(true|false)\b/g,                                   '<span class="json-boolean">$1</span>')
    .replace(/\bnull\b/g,                                           '<span class="json-null">null</span>');
}

export default function ResponseViewer({ result }) {
  const [copied, setCopied]     = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  if (!result) return null;

  const { status, data, error, durationMs, method, url } = result;
  const isOk      = status >= 200 && status < 300;
  const formatted = JSON.stringify(data ?? error, null, 2);

  const copy = () => {
    navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mt-4 rounded-xl overflow-hidden" style={{ border: "1px solid rgba(255,255,255,0.08)" }}>
      {/* Header */}
      <div
        onClick={() => setCollapsed(!collapsed)}
        style={{
          background: isOk ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)",
          borderBottom: isOk ? "1px solid rgba(16,185,129,0.15)" : "1px solid rgba(239,68,68,0.15)",
        }}
        className="flex items-center justify-between px-4 py-2.5 cursor-pointer"
      >
        <div className="flex items-center gap-3">
          {collapsed
            ? <ChevronRight size={14} style={{ color: "rgba(255,255,255,0.4)" }} />
            : <ChevronDown  size={14} style={{ color: "rgba(255,255,255,0.4)" }} />}
          <span
            className="font-mono text-xs font-semibold px-2 py-0.5 rounded"
            style={{
              background: isOk ? "rgba(16,185,129,0.15)" : "rgba(239,68,68,0.15)",
              color:      isOk ? "#34d399" : "#f87171",
            }}
          >
            {status}
          </span>
          <span className="font-mono text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>
            {method} {url}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {durationMs != null && (
            <span className="font-mono text-xs" style={{ color: "rgba(255,255,255,0.25)" }}>
              {durationMs}ms
            </span>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); copy(); }}
            className="p-1 rounded transition-colors"
            style={{ color: "rgba(255,255,255,0.35)" }}
          >
            {copied
              ? <Check size={13} style={{ color: "#34d399" }} />
              : <Copy  size={13} />}
          </button>
        </div>
      </div>

      {/* Body */}
      {!collapsed && (
        <div className="overflow-x-auto" style={{ background: "#050810", maxHeight: "24rem", padding: "1rem" }}>
          <pre
            className="font-mono text-xs leading-relaxed"
            dangerouslySetInnerHTML={{ __html: highlight(formatted) }}
          />
        </div>
      )}
    </div>
  );
}
