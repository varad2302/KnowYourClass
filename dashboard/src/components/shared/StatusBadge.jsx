export default function StatusBadge({ status }) {
  const styles = {
    idle: {
      background: "rgba(255,255,255,0.04)",
      color: "rgba(255,255,255,0.35)",
      border: "1px solid rgba(255,255,255,0.08)",
    },
    loading: {
      background: "rgba(79,110,247,0.1)",
      color: "#7b96f9",
      border: "1px solid rgba(79,110,247,0.25)",
    },
    success: {
      background: "rgba(16,185,129,0.1)",
      color: "#34d399",
      border: "1px solid rgba(16,185,129,0.25)",
    },
    error: {
      background: "rgba(239,68,68,0.1)",
      color: "#f87171",
      border: "1px solid rgba(239,68,68,0.25)",
    },
  };

  const labels = { idle: "Idle", loading: "Loading…", success: "Success", error: "Error" };
  const s = styles[status] || styles.idle;

  return (
    <span
      className="text-xs font-medium px-2.5 py-1 rounded-full"
      style={{ ...s, animation: status === "loading" ? "pulse-dot 1.5s ease-in-out infinite" : "none" }}
    >
      {labels[status] || status}
    </span>
  );
}
