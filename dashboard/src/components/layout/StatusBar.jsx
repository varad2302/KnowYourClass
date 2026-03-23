import { useEffect, useState } from "react";
import { api } from "../../api/client";

const BREATHE_CSS = `
  @keyframes breathe {
    0%,  100% { opacity: 1;    transform: scale(1);    }
    50%        { opacity: 0.35; transform: scale(0.85); }
  }
  @keyframes breathe-text {
    0%,  100% { opacity: 0.9; }
    50%        { opacity: 0.3; }
  }
  .status-dot-online {
    animation: breathe 2.8s ease-in-out infinite;
  }
  .status-text-online {
    animation: breathe-text 2.8s ease-in-out infinite;
  }
`;

export default function StatusBar({ apiUrl, rightSlot }) {
  const [alive,    setAlive]    = useState(null);
  const [checking, setChecking] = useState(false);

  const ping = async () => {
    setChecking(true);
    try   { await api.health(); setAlive(true);  }
    catch { setAlive(false); }
    finally { setChecking(false); }
  };

  useEffect(() => {
    ping();
    const t = setInterval(ping, 30_000);
    return () => clearInterval(t);
  }, []);

  const isOnline   = alive === true;
  const isOffline  = alive === false;
  const isPending  = alive === null;

  const dotColor  = isPending ? "rgba(255,255,255,0.25)"
                  : isOnline  ? "#34d399"
                  :             "#f87171";

  const textColor = isPending ? "rgba(255,255,255,0.25)"
                  : isOnline  ? "#34d399"
                  :             "#f87171";

  const statusText = checking  ? "Checking…"
                   : isPending ? "…"
                   : isOnline  ? "Online"
                   :             "Offline";

  return (
    <>
      <style>{BREATHE_CSS}</style>

      <div
        className="h-9 px-4 flex items-center justify-between text-xs"
        style={{ background: "#060b18", borderBottom: "1px solid rgba(255,255,255,0.05)" }}
      >
        {/* ── Left: brand + url + breathing status ── */}
        <div className="flex items-center gap-3">
          <span
            className="font-semibold tracking-widest uppercase text-[10px]"
            style={{ color: "rgba(255,255,255,0.7)" }}
          >
            KnowMyClass
          </span>

          <span style={{ color: "rgba(255,255,255,0.15)" }}>|</span>

          <span className="font-mono" style={{ color: "rgba(255,255,255,0.35)" }}>
            {apiUrl}
          </span>

          <span style={{ color: "rgba(255,255,255,0.15)" }}>·</span>

          {/* Dot — breathes when online, solid when offline/pending */}
          <span
            className={isOnline ? "status-dot-online" : undefined}
            style={{
              width:        6,
              height:       6,
              borderRadius: "50%",
              background:   dotColor,
              display:      "inline-block",
              flexShrink:   0,
              // Solid glow ring when offline
              boxShadow: isOffline ? "0 0 0 2px rgba(248,113,113,0.25)" : "none",
            }}
          />

          {/* Text — breathes in sync with dot when online */}
          <span
            className={isOnline ? "status-text-online" : undefined}
            style={{ color: textColor }}
          >
            {statusText}
          </span>
        </div>

        {/* ── Right slot: profile button etc. ── */}
        {rightSlot && (
          <div className="flex items-center">
            {rightSlot}
          </div>
        )}
      </div>
    </>
  );
}
