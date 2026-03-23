import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { Eye, EyeOff, BookOpen, Loader2 } from "lucide-react";

export default function LoginPage() {
  const { login, register } = useAuth();
  const [mode,     setMode]     = useState("login");  // "login" | "signup"
  const [username, setUsername] = useState("");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [confirm,  setConfirm]  = useState("");
  const [showPwd,  setShowPwd]  = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");

  const isLogin  = mode === "login";
  const canSubmit = username && password && (isLogin || (email && confirm));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!isLogin && password !== confirm) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        await login(username, password);
      } else {
        await register(username, email, password);
      }
      // AuthContext sets user → App.jsx renders dashboard automatically
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        setError(detail.map((d) => d.msg).join(" · "));
      } else {
        setError(detail || err.message || "Something went wrong");
      }
    } finally {
      setLoading(false);
    }
  };

  const field = {
    background: "rgba(255,255,255,0.05)",
    border:     "1px solid rgba(255,255,255,0.1)",
    color:      "#e8eaf6",
    outline:    "none",
    transition: "border-color 0.15s",
  };
  const focusField = { ...field, border: "1px solid rgba(123,150,249,0.6)" };

  const [focused, setFocused] = useState({});
  const f = (name) => ({
    style:       focused[name] ? focusField : field,
    onFocus:     () => setFocused((p) => ({ ...p, [name]: true })),
    onBlur:      () => setFocused((p) => ({ ...p, [name]: false })),
    disabled:    loading,
    className:   "w-full px-4 py-3 rounded-xl text-sm",
  });

  return (
    <div
      className="min-h-screen flex items-center justify-center"
      style={{ background: "linear-gradient(135deg, #060a18 0%, #0b1120 100%)" }}
    >
      <div
        className="w-full max-w-md p-8 rounded-2xl"
        style={{
          background:  "rgba(255,255,255,0.03)",
          border:      "1px solid rgba(255,255,255,0.08)",
          backdropFilter: "blur(12px)",
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 mb-8">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: "linear-gradient(135deg,#4f6ef7,#7c3aed)" }}
          >
            <BookOpen size={18} color="white" />
          </div>
          <span className="text-white font-semibold text-lg tracking-tight">KnowMyClass</span>
        </div>

        {/* Mode toggle */}
        <div
          className="flex rounded-xl p-1 mb-6"
          style={{ background: "rgba(255,255,255,0.05)" }}
        >
          {["login", "signup"].map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(""); }}
              disabled={loading}
              className="flex-1 py-2 rounded-lg text-sm font-medium transition-all"
              style={{
                background: mode === m ? "rgba(79,110,247,0.3)" : "transparent",
                color:      mode === m ? "#7b96f9" : "rgba(255,255,255,0.4)",
                border:     mode === m ? "1px solid rgba(79,110,247,0.3)" : "1px solid transparent",
              }}
            >
              {m === "login" ? "Sign In" : "Create Account"}
            </button>
          ))}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>
              Username
            </label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="your_username"
              autoComplete="username"
              {...f("username")}
            />
          </div>

          {!isLogin && (
            <div>
              <label className="block text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                {...f("email")}
              />
            </div>
          )}

          <div>
            <label className="block text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>
              Password
            </label>
            <div className="relative">
              <input
                type={showPwd ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isLogin ? "••••••••" : "Min 8 chars, 1 uppercase, 1 digit"}
                autoComplete={isLogin ? "current-password" : "new-password"}
                {...f("password")}
                style={{ ...(focused.password ? focusField : field), paddingRight: "2.75rem" }}
                className="w-full px-4 py-3 rounded-xl text-sm pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2"
                style={{ color: "rgba(255,255,255,0.3)" }}
                tabIndex={-1}
              >
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {!isLogin && (
            <div>
              <label className="block text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>
                Confirm Password
              </label>
              <input
                type={showPwd ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                {...f("confirm")}
              />
            </div>
          )}

          {/* Error */}
          {error && (
            <div
              className="px-4 py-3 rounded-xl text-sm"
              style={{
                background: "rgba(239,68,68,0.08)",
                border:     "1px solid rgba(239,68,68,0.2)",
                color:      "#f87171",
              }}
            >
              {error}
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading || !canSubmit}
            className="flex items-center justify-center gap-2 py-3 rounded-xl text-white text-sm font-medium mt-1 transition-opacity"
            style={{
              background: "linear-gradient(135deg,#4f6ef7,#7c3aed)",
              opacity:    loading || !canSubmit ? 0.5 : 1,
              cursor:     loading || !canSubmit ? "not-allowed" : "pointer",
            }}
          >
            {loading && <Loader2 size={14} className="animate-spin" />}
            {loading
              ? (isLogin ? "Signing in…" : "Creating account…")
              : (isLogin ? "Sign In" : "Create Account")}
          </button>
        </form>

        {/* Footer note */}
        <p className="text-center text-xs mt-6" style={{ color: "rgba(255,255,255,0.2)" }}>
          {isLogin
            ? "Don't have an account? "
            : "Already have an account? "}
          <button
            onClick={() => { setMode(isLogin ? "signup" : "login"); setError(""); }}
            className="underline"
            style={{ color: "rgba(123,150,249,0.7)" }}
          >
            {isLogin ? "Create one" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
