import { useState } from "react";
import { api } from "../../api/client";
import ResponseViewer from "../shared/ResponseViewer";
import StatusBadge from "../shared/StatusBadge";
import LoadingSpinner from "../shared/LoadingSpinner";
import { Users, Database } from "lucide-react";

export default function StudentsPanel({ courseId, onStudentSelect }) {
  const [status, setStatus]     = useState("idle");
  const [result, setResult]     = useState(null);
  const [students, setStudents] = useState([]);
  const [total, setTotal]       = useState(null);  // total in DB for this course
  const [cid, setCid]           = useState(courseId || "");

  const run = async () => {
    setStatus("loading");
    setResult(null);
    setTotal(null);
    try {
      const res = await api.listStudents(cid);
      setStudents(res.data.students || []);
      setTotal(res.data.total ?? res.data.students?.length ?? 0);
      setStatus("success");
      setResult({
        status: res.status,
        data: res.data,
        durationMs: res.durationMs,
        method: "GET",
        url: `/students/list?course_id=${cid}`,
      });
    } catch (e) {
      setStatus("error");
      setResult({
        status: e.response?.status || 0,
        error:  e.response?.data   || { message: e.message },
        method: "GET",
        url: `/students/list?course_id=${cid}`,
      });
    }
  };

  const inputStyle = {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#e8eaf6",
    outline: "none",
  };

  return (
    <div className="p-8" style={{ maxWidth: "800px" }}>
      {/* Header */}
      <div className="flex items-center gap-3 mb-1">
        <Users size={18} style={{ color: "#7b96f9" }} />
        <h2 className="text-lg font-semibold">List Cached Students</h2>
        <StatusBadge status={status} />
      </div>
      <p className="text-sm mb-8" style={{ color: "rgba(255,255,255,0.38)" }}>
        Returns all students currently stored in the local cache for a given course.
      </p>

      {/* Controls */}
      <div className="flex gap-3 mb-6 items-center">
        <input
          value={cid}
          onChange={(e) => setCid(e.target.value)}
          placeholder="Course ID"
          className="px-4 py-2.5 rounded-lg font-mono text-sm"
          style={{ ...inputStyle, width: "160px" }}
        />
        <button
          onClick={run}
          disabled={status === "loading" || !cid}
          className="px-5 py-2.5 rounded-lg text-white text-sm font-medium"
          style={{
            background: "#4f6ef7",
            opacity: status === "loading" || !cid ? 0.5 : 1,
            cursor: status === "loading" || !cid ? "not-allowed" : "pointer",
          }}
        >
          Fetch List
        </button>
        {status === "loading" && <LoadingSpinner />}
      </div>

      {/* Cache count badge — shown after a successful fetch */}
      {status === "success" && total !== null && (
        <div className="flex items-center gap-4 mb-5">
          {/* Total in DB */}
          <div
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl"
            style={{
              background: "rgba(79,110,247,0.08)",
              border: "1px solid rgba(79,110,247,0.2)",
            }}
          >
            <Database size={14} style={{ color: "#7b96f9" }} />
            <div>
              <p className="text-xs" style={{ color: "rgba(255,255,255,0.38)" }}>
                Total in cache
              </p>
              <p className="text-xl font-semibold leading-tight" style={{ color: "#7b96f9" }}>
                {total}
              </p>
            </div>
          </div>

          {/* Showing count (differs from total if paginated) */}
          {students.length !== total && (
            <div
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl"
              style={{
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <Users size={14} style={{ color: "rgba(255,255,255,0.4)" }} />
              <div>
                <p className="text-xs" style={{ color: "rgba(255,255,255,0.38)" }}>
                  Showing
                </p>
                <p className="text-xl font-semibold leading-tight" style={{ color: "rgba(255,255,255,0.7)" }}>
                  {students.length}
                </p>
              </div>
            </div>
          )}

          {/* Empty cache hint */}
          {total === 0 && (
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.35)" }}>
              Cache is empty for this course — run{" "}
              <span style={{ color: "#7b96f9" }}>Bulk Populate</span> to fill it.
            </p>
          )}
        </div>
      )}

      {/* Student table */}
      {students.length > 0 && (
        <div
          className="mb-6 rounded-xl overflow-hidden"
          style={{ border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <table className="w-full text-sm">
            <thead>
              <tr
                style={{
                  background: "rgba(255,255,255,0.03)",
                  color: "rgba(255,255,255,0.38)",
                  fontSize: "11px",
                }}
              >
                <th className="px-4 py-3 text-left uppercase tracking-wider">Name</th>
                <th className="px-4 py-3 text-left uppercase tracking-wider">User ID</th>
                <th className="px-4 py-3 text-left uppercase tracking-wider">SIS ID</th>
                <th className="px-4 py-3 text-left uppercase tracking-wider">Last Updated</th>
                <th className="px-4 py-3 text-left"></th>
              </tr>
            </thead>
            <tbody>
              {students.map((s, i) => (
                <tr
                  key={s.user_id}
                  style={{
                    borderTop: "1px solid rgba(255,255,255,0.05)",
                    background: i % 2 === 0 ? "rgba(255,255,255,0.01)" : "transparent",
                  }}
                >
                  <td className="px-4 py-3 font-medium">{s.student_name}</td>
                  <td className="px-4 py-3 font-mono" style={{ color: "rgba(255,255,255,0.45)" }}>
                    {s.user_id}
                  </td>
                  <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.35)" }}>
                    {s.sis_user_id || "—"}
                  </td>
                  <td className="px-4 py-3 text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                    {s.updated_at ? new Date(s.updated_at).toLocaleString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => onStudentSelect(s.user_id, s.student_name)}
                      className="text-xs transition-colors"
                      style={{ color: "#7b96f9" }}
                    >
                      Select →
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ResponseViewer result={result} />
    </div>
  );
}
