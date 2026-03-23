// src/components/panels/CoursesPanel.jsx

import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { BookOpen, ChevronRight } from "lucide-react";

export default function CoursesPanel({ onCourseSelect }) {
  const [status, setStatus]   = useState("idle");
  const [result, setResult]   = useState(null);
  const [courses, setCourses] = useState([]);

  const run = async () => {
    setStatus("loading"); setResult(null); setCourses([]);
    try {
      const res = await api.courses();
      setCourses(res.data || []);
      setStatus("success");
      setResult({
        status: res.status, data: res.data,
        durationMs: res.durationMs, method: "GET",
        url: "/canvas/courses",
      });
    } catch (e) {
      setStatus("error");
      setResult({
        status: e.response?.status || 0,
        error:  e.response?.data   || { message: e.message },
        method: "GET", url: "/canvas/courses",
      });
    }
  };

  return (
    <div className="p-8" style={{ maxWidth: "720px" }}>
      <div className="flex items-center gap-3 mb-1">
        <BookOpen size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">Teacher Courses</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.38)" }}>
        Fetches your teacher-enrolled courses via the backend Canvas proxy.
        Click a course to use its ID across all panels.
      </p>

      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={run}
          disabled={status === "loading"}
          className="px-5 py-2.5 rounded-lg text-white text-sm font-medium"
          style={{ background: "#4f6ef7", opacity: status === "loading" ? 0.5 : 1 }}
        >
          Fetch Courses
        </button>
        {status === "loading" && <LoadingSpinner label="Fetching via backend proxy…" />}
      </div>

      {courses.length > 0 && (
        <div className="mb-6 space-y-2">
          <p className="text-xs uppercase tracking-widest mb-3"
            style={{ color: "rgba(255,255,255,0.25)" }}>
            {courses.length} course(s) — click to select
          </p>
          {courses.map((c) => (
            <button
              key={c.id}
              onClick={() => onCourseSelect(c.id)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-lg card-glow text-left transition-all"
            >
              <div>
                <p className="text-sm font-medium" style={{ color: "rgba(255,255,255,0.85)" }}>
                  {c.name || "Unnamed Course"}
                </p>
                <p className="text-xs font-mono mt-0.5" style={{ color: "rgba(255,255,255,0.32)" }}>
                  ID: {c.id} · {c.course_code || "—"}
                </p>
              </div>
              <ChevronRight size={14} style={{ color: "rgba(255,255,255,0.2)" }} />
            </button>
          ))}
        </div>
      )}

      <ResponseViewer result={result} />
    </div>
  );
}
