import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, clearAccessToken, setAccessToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user,         setUser]         = useState(null);
  const [initializing, setInitializing] = useState(true);
  const refreshTimerRef = useRef(null);

  const scheduleRefresh = useCallback((expiresInSeconds) => {
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    const delay = Math.max((expiresInSeconds - 60) * 1000, 5_000);
    refreshTimerRef.current = setTimeout(async () => {
      try {
        const res = await api.refresh();
        setAccessToken(res.data.access_token);
        scheduleRefresh(res.data.expires_in);
      } catch {
        setUser(null);
        clearAccessToken();
      }
    }, delay);
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await api.refresh();
        if (cancelled) return;
        setAccessToken(res.data.access_token);
        scheduleRefresh(res.data.expires_in);
        const me = await api.me();
        if (cancelled) return;
        setUser(me.data);
      } catch {
        clearAccessToken();
      } finally {
        if (!cancelled) setInitializing(false);
      }
    })();

    const onExpired = () => { setUser(null); clearAccessToken(); };
    window.addEventListener("auth:expired", onExpired);

    return () => {
      cancelled = true;
      window.removeEventListener("auth:expired", onExpired);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, [scheduleRefresh]);

  const login = useCallback(async (username, password) => {
    const res = await api.login({ username, password });
    setAccessToken(res.data.access_token);
    scheduleRefresh(res.data.expires_in);
    const me = await api.me();
    setUser(me.data);
    return me.data;
  }, [scheduleRefresh]);

  const register = useCallback(async (username, email, password) => {
    await api.register({ username, email, password });
    return login(username, password);
  }, [login]);

  const logout = useCallback(async () => {
    try { await api.logout(); } catch { /* ignore */ }
    clearAccessToken();
    if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    setUser(null);
  }, []);

  // Re-fetches /auth/me and syncs user state — called by ProfilePage after saving Canvas credentials
  const refreshUser = useCallback(async () => {
    const me = await api.me();
    setUser(me.data);
    return me.data;
  }, []);

  return (
    // ↓ refreshUser added here — was missing before
    <AuthContext.Provider value={{ user, initializing, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
