import axios from "axios";

const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

// ── Module-level token store ──────────────────────────────────────────────────
// Stored in memory — never in localStorage (XSS protection).
// Set by AuthContext after every login / refresh.
let _accessToken = null;

export function setAccessToken(token) { _accessToken = token; }
export function clearAccessToken()    { _accessToken = null;  }
export function getAccessToken()      { return _accessToken;  }

// ── Axios instance ────────────────────────────────────────────────────────────
const http = axios.create({ baseURL: BASE, timeout: 120_000, withCredentials: true });

// Attach Bearer token + measure latency
http.interceptors.request.use((cfg) => {
  cfg._startMs = Date.now();
  if (_accessToken) cfg.headers.Authorization = `Bearer ${_accessToken}`;
  return cfg;
});

http.interceptors.response.use(
  (res) => {
    res.durationMs = res.config._startMs ? Date.now() - res.config._startMs : null;
    return res;
  },
  async (err) => {
    if (err.config) {
      err.durationMs = err.config._startMs ? Date.now() - err.config._startMs : null;
    }

    const isRefreshEndpoint = err.config?.url?.includes("/auth/refresh");
    const isAuthEndpoint    = err.config?.url?.includes("/auth/login") ||
                              err.config?.url?.includes("/auth/register");

    // Only attempt auto-refresh for non-auth endpoints, once per request
    if (
      err.response?.status === 401 &&
      !err.config?._retry &&
      !isRefreshEndpoint &&
      !isAuthEndpoint
    ) {
      err.config._retry = true;
      try {
        const res = await http.post("/auth/refresh");
        setAccessToken(res.data.access_token);
        err.config.headers.Authorization = `Bearer ${res.data.access_token}`;
        return http(err.config);
      } catch {
        clearAccessToken();
        window.dispatchEvent(new Event("auth:expired"));
      }
    }

    return Promise.reject(err);
  }
);

// ── SSE helper — attaches Bearer token to fetch calls ────────────────────────
function _streamSSE(url, onProgress, onDone, onError) {
  const headers = { "Content-Type": "application/json" };
  if (_accessToken) headers.Authorization = `Bearer ${_accessToken}`;

  fetch(url, { method: "POST", headers, credentials: "include" })
    .then(async (res) => {
      if (res.status === 401) { onError({ message: "Session expired. Please log in again." }); return; }
      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer    = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop();

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === "done" || event.type === "stopped") { onDone(event); return; }
            if (event.type === "error")                             { onError(event); return; }
            if (event.type === "progress" || event.type === "status") onProgress(event);
          } catch { /* malformed chunk */ }
        }
      }
    })
    .catch((err) => onError({ message: err.message }));
}

// ── API surface ───────────────────────────────────────────────────────────────
export const api = {
  // Auth
  register:  (body) => http.post("/auth/register", body),
  login:     (body) => http.post("/auth/login", body),
  refresh:   ()     => http.post("/auth/refresh"),
  logout:    ()     => http.post("/auth/logout"),
  me:        ()     => http.get("/auth/me"),
  updateCanvas:  (body) => http.patch("/auth/canvas", body), 

  // App
  health:       ()                       => http.get("/health"),
  listStudents: (courseId, skip = 0, limit = 100) =>
    http.get("/students/list", { params: { course_id: courseId, skip, limit } }),
  getSummary:   (name, courseId, type = "detailed", force = false, provider = "cohere") => http.get("/students/summary", { params: { name, course_id: courseId, summary_type: type, force_refresh: force, llm_provider: provider } }),
  getStudent:   (userId, courseId, force = false, type = "detailed", provider = "cohere") =>
    http.get(`/students/${userId}`, { params: { course_id: courseId, force_refresh: force, summary_type: type, llm_provider: provider } }),
  createCache:  (userId, body)           => http.post(`/students/${userId}/cache`, body),
  patchCache:   (userId, courseId, body) => http.patch(`/students/${userId}/cache`, body, { params: { course_id: courseId } }),
  deleteCache:  (userId, courseId)       => http.delete(`/students/${userId}/cache`, { params: { course_id: courseId } }),
  courses:      ()                       => http.get("/canvas/courses"),
  enrollments:  (courseId)               => http.get(`/canvas/courses/${courseId}/enrollments`),
  stopBulkPopulate: (runId)              => fetch(`${BASE}/students/bulk-populate/stop/${runId}`, {
                                                method: "POST",
                                                headers: _accessToken ? { Authorization: `Bearer ${_accessToken}` } : {},
                                                credentials: "include",
                                              }).then((r) => r.json()).catch((err) => console.error("Stop failed:", err)),
  bulkPopulate: (courseId, onProgress, onDone, onError) => _streamSSE(`${BASE}/students/bulk-populate/${courseId}`, onProgress, onDone, onError),
  bulkPopulateBatched: (courseId, onProgress, onDone, onError) => _streamSSE(`${BASE}/students/bulk-populate-batched/${courseId}`, onProgress, onDone, onError),

  // Documents
  uploadDocument: (formData) => http.post("/documents/", formData, { headers: { "Content-Type": "multipart/form-data" } }),
  listDocuments:  (skip = 0, limit = 100) => http.get("/documents/", { params: { skip, limit } }),
  updateDocument: (docId, body) => http.patch(`/documents/${docId}`, body),
  deleteDocument: (docId) => http.delete(`/documents/${docId}`),

  // Generate Question
  generateQuestion: (userId, courseId, provider = "cohere") => http.post(`/students/${userId}/generate-question`, null, { params: { course_id: courseId, llm_provider: provider } }),
  getQuestionMetrics: (userId, courseId, question) => http.post(`/students/${userId}/question-metrics`, { course_id: courseId, question }),
  evaluateQuestion: (userId, courseId, question) => http.post(`/students/${userId}/evaluate-question`, { course_id: courseId, question }),
};
