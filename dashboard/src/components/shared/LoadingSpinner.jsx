export default function LoadingSpinner({ size = 20, label = "" }) {
  return (
    <div className="flex items-center gap-2" style={{ color: "rgba(255,255,255,0.45)" }}>
      <svg
        width={size} height={size} viewBox="0 0 24 24" fill="none"
        style={{ animation: "spin 0.8s linear infinite" }}
      >
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        <circle cx="12" cy="12" r="10" stroke="currentColor"
          strokeWidth="3" strokeDasharray="40" strokeDashoffset="10"
          strokeLinecap="round" opacity="0.25" />
        <path d="M12 2a10 10 0 0 1 10 10" stroke="#4f6ef7"
          strokeWidth="3" strokeLinecap="round" />
      </svg>
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}
