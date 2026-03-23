import { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../api/client";

export default function ProfilePage({ onBack }) {
  const { user, refreshUser } = useAuth();

  // Canvas credential fields
  const [canvasUrl,   setCanvasUrl]   = useState(user?.canvas_base_url   || "");
  const [canvasToken, setCanvasToken] = useState("");

  // UI state
  const [saving,      setSaving]      = useState(false);
  const [saveMsg,     setSaveMsg]     = useState(null); // { type: "ok"|"err", text }

  // Determine if anything has changed from what's already saved
  const urlChanged   = canvasUrl.trim() !== (user?.canvas_base_url || "");
  const tokenChanged = canvasToken.trim() !== "";
  const isDirty      = urlChanged || tokenChanged;

  // Sync if user object updates externally (e.g. after save)
  useEffect(() => {
    setCanvasUrl(user?.canvas_base_url || "");
  }, [user?.canvas_base_url]);

  async function handleSave() {
    if (!canvasUrl.trim()) {
      setSaveMsg({ type: "err", text: "Institution URL cannot be empty." });
      return;
    }
    if (tokenChanged && !canvasToken.trim()) {
      setSaveMsg({ type: "err", text: "Token cannot be empty." });
      return;
    }
    // If only URL changed but token field is empty, we need the user to re-enter the token
    if (urlChanged && !tokenChanged) {
      setSaveMsg({ type: "err", text: "Re-enter your Canvas token when changing the institution URL." });
      return;
    }

    setSaving(true);
    setSaveMsg(null);
    try {
      await api.updateCanvas({ canvas_base_url: canvasUrl.trim(), canvas_access_token: canvasToken.trim() });
      await refreshUser();
      setCanvasToken(""); // clear token field — it's saved, don't show plaintext
      setSaveMsg({ type: "ok", text: "Canvas credentials saved successfully." });
    } catch (err) {
      const detail = err.response?.data?.detail || err.message || "Save failed.";
      setSaveMsg({ type: "err", text: detail });
    } finally {
      setSaving(false);
    }
  }

  function fmt(dateStr) {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleString(undefined, {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  }

  return (
    <div style={styles.page}>
      {/* ── Header ── */}
      <div style={styles.header}>
        <button onClick={onBack} style={styles.backBtn}>
          ← Back
        </button>
        <h1 style={styles.heading}>Profile</h1>
      </div>

      <div style={styles.content}>

        {/* ── Account Info ── */}
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>Account</h2>
          <div style={styles.grid}>
            <InfoRow label="User ID"     value={`#${user?.id}`} mono />
            <InfoRow label="Username"    value={user?.username} />
            <InfoRow label="Email"       value={user?.email} />
            <InfoRow label="Member since" value={fmt(user?.created_at)} />
            <InfoRow label="Last login"  value={fmt(user?.last_login_at)} />
            <InfoRow
              label="Canvas status"
              value={user?.canvas_configured ? "✅ Configured" : "⚠️ Not configured"}
            />
          </div>
        </section>

        {/* ── Canvas Credentials ── */}
        <section style={styles.card}>
          <h2 style={styles.cardTitle}>Canvas Integration</h2>
          <p style={styles.hint}>
            Your Canvas API token is stored server-side and never exposed after saving.
            To update it, simply paste a new token and click Save.
          </p>

          <label style={styles.label}>Institution URL</label>
          <input
            style={styles.input}
            type="url"
            placeholder="https://yourschool.instructure.com"
            value={canvasUrl}
            onChange={(e) => { setCanvasUrl(e.target.value); setSaveMsg(null); }}
          />

          <label style={styles.label}>
            API Token
            {user?.canvas_configured && (
              <span style={styles.badge}>token saved — paste new to replace</span>
            )}
          </label>
          <input
            style={styles.input}
            type="password"
            placeholder={user?.canvas_configured ? "••••••••••••••••" : "Paste your Canvas API token"}
            value={canvasToken}
            onChange={(e) => { setCanvasToken(e.target.value); setSaveMsg(null); }}
            autoComplete="new-password"
          />

          {/* Save button — only visible when dirty */}
          <div style={{ ...styles.saveRow, opacity: isDirty ? 1 : 0, pointerEvents: isDirty ? "auto" : "none" }}>
            <button
              style={{ ...styles.saveBtn, opacity: saving ? 0.6 : 1 }}
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
            {saveMsg && (
              <span style={{ ...styles.msg, color: saveMsg.type === "ok" ? "#4ade80" : "#f87171" }}>
                {saveMsg.text}
              </span>
            )}
          </div>

          {/* Show non-dirty success/error too */}
          {!isDirty && saveMsg && (
            <span style={{ ...styles.msg, color: saveMsg.type === "ok" ? "#4ade80" : "#f87171", display: "block", marginTop: 8 }}>
              {saveMsg.text}
            </span>
          )}
        </section>

        {/* ── Danger Zone: Logout ── */}
        <section style={{ ...styles.card, borderColor: "#450a0a" }}>
          <h2 style={{ ...styles.cardTitle, color: "#f87171" }}>Session</h2>
          <p style={styles.hint}>
            Logging out clears your session. You will need to sign in again to access the app.
          </p>
          <LogoutButton />
        </section>

      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function InfoRow({ label, value, mono = false }) {
  return (
    <div style={styles.infoRow}>
      <span style={styles.infoLabel}>{label}</span>
      <span style={{ ...styles.infoValue, fontFamily: mono ? "monospace" : "inherit" }}>
        {value ?? "—"}
      </span>
    </div>
  );
}

function LogoutButton() {
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);
    try {
      await api.logout();
    } catch { /* best-effort */ }
    logout(); // clears in-memory token + AuthContext state → triggers redirect to login
  }

  return (
    <button
      style={{ ...styles.logoutBtn, opacity: busy ? 0.6 : 1 }}
      onClick={handleLogout}
      disabled={busy}
    >
      {busy ? "Logging out…" : "Log Out"}
    </button>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = {
  page: {
    minHeight: "100vh",
    backgroundColor: "#0f172a",
    color: "#e2e8f0",
    fontFamily: "'Inter', system-ui, sans-serif",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 16,
    padding: "20px 32px",
    borderBottom: "1px solid #1e293b",
    backgroundColor: "#0f172a",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  backBtn: {
    background: "none",
    border: "1px solid #334155",
    color: "#94a3b8",
    borderRadius: 6,
    padding: "6px 14px",
    cursor: "pointer",
    fontSize: 14,
    transition: "border-color 0.15s, color 0.15s",
  },
  heading: {
    margin: 0,
    fontSize: 22,
    fontWeight: 600,
    color: "#f1f5f9",
  },
  content: {
    maxWidth: 640,
    margin: "0 auto",
    padding: "32px 24px",
    display: "flex",
    flexDirection: "column",
    gap: 24,
  },
  card: {
    backgroundColor: "#1e293b",
    border: "1px solid #334155",
    borderRadius: 12,
    padding: "24px 28px",
  },
  cardTitle: {
    margin: "0 0 18px",
    fontSize: 15,
    fontWeight: 600,
    color: "#94a3b8",
    textTransform: "uppercase",
    letterSpacing: "0.07em",
  },
  grid: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  infoRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 0",
    borderBottom: "1px solid #0f172a",
  },
  infoLabel: {
    fontSize: 14,
    color: "#64748b",
  },
  infoValue: {
    fontSize: 14,
    color: "#e2e8f0",
    fontWeight: 500,
  },
  hint: {
    fontSize: 13,
    color: "#64748b",
    margin: "0 0 18px",
    lineHeight: 1.6,
  },
  label: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 13,
    color: "#94a3b8",
    fontWeight: 500,
    marginBottom: 6,
    marginTop: 14,
  },
  badge: {
    fontSize: 11,
    color: "#4ade80",
    backgroundColor: "#052e16",
    border: "1px solid #166534",
    borderRadius: 4,
    padding: "1px 7px",
    fontWeight: 400,
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    backgroundColor: "#0f172a",
    border: "1px solid #334155",
    borderRadius: 7,
    color: "#e2e8f0",
    fontSize: 14,
    padding: "10px 13px",
    outline: "none",
    fontFamily: "monospace",
    transition: "border-color 0.15s",
  },
  saveRow: {
    display: "flex",
    alignItems: "center",
    gap: 14,
    marginTop: 20,
    transition: "opacity 0.2s",
  },
  saveBtn: {
    backgroundColor: "#3b82f6",
    color: "#fff",
    border: "none",
    borderRadius: 7,
    padding: "9px 22px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    transition: "opacity 0.15s",
  },
  msg: {
    fontSize: 13,
    fontWeight: 500,
  },
  logoutBtn: {
    backgroundColor: "#7f1d1d",
    color: "#fca5a5",
    border: "1px solid #991b1b",
    borderRadius: 7,
    padding: "9px 22px",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    transition: "opacity 0.15s",
    marginTop: 4,
  },
};
