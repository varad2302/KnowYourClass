import { useState }          from "react";
import { useAuth }           from "./context/AuthContext";
import LoginPage             from "./components/auth/LoginPage";
import LoadingSpinner        from "./components/shared/LoadingSpinner";
import Sidebar               from "./components/layout/SideBar";
import StatusBar             from "./components/layout/StatusBar";
import HealthPanel           from "./components/panels/HealthPanel";
import CoursesPanel          from "./components/panels/CoursesPanel";
import StudentsPanel         from "./components/panels/StudentsPanel";
import SummaryPanel          from "./components/panels/SummaryPanel";
import CreatePanel           from "./components/panels/CreatePanel";
import PatchPanel            from "./components/panels/PatchPanel";
import DeletePanel           from "./components/panels/DeletePanel";
import BulkPopulatePanel     from "./components/panels/BulkPopulatePanel";
import ProfilePage           from "./components/panels/ProfilePage";
import DocumentManager       from "./components/panels/DocumentManager";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function App() {
  const { user, initializing } = useAuth();

  // ── All hooks must be declared before any conditional return ──────────────
  // Moving them here fixes the Rules of Hooks violation in the original file
  // (useState was called after `if (!user) return <LoginPage />`)
  const [active,           setActive]    = useState("health");
  const [selectedCourseId, setCourse]    = useState("");
  const [selectedUserId,   setUserId]    = useState("");
  const [selectedName,     setName]      = useState("");
  const [showProfile,      setShowProfile] = useState(false);

  if (initializing) {
    return (
      <div className="min-h-screen flex items-center justify-center"
           style={{ background: "#060a18" }}>
        <LoadingSpinner />
      </div>
    );
  }

  if (!user) return <LoginPage />;

  // Full-page profile — replaces the entire shell
  if (showProfile) {
    return <ProfilePage onBack={() => setShowProfile(false)} />;
  }

  const handleCourseSelect = (id) => {
    setCourse(String(id));
    setActive("students");
  };

  const handleStudentSelect = (uid, name) => {
    setUserId(String(uid));
    setName(name || "");
    setActive("summary");
  };

  const panels = {
    health:   <HealthPanel />,
    courses:  <CoursesPanel  onCourseSelect={handleCourseSelect} />,
    students: <StudentsPanel courseId={selectedCourseId} onStudentSelect={handleStudentSelect} />,
    summary:  <SummaryPanel  courseId={selectedCourseId} studentName={selectedName} userId={selectedUserId} />,
    create:   <CreatePanel   courseId={selectedCourseId} userId={selectedUserId} studentName={selectedName} />,
    patch:    <PatchPanel    courseId={selectedCourseId} userId={selectedUserId} />,
    delete:   <DeletePanel   courseId={selectedCourseId} userId={selectedUserId} />,
    bulk:     <BulkPopulatePanel courseId={selectedCourseId} />,
    documents:<DocumentManager />,
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>

      {/* ── Top bar: StatusBar + Profile button overlaid top-right ── */}
      <StatusBar
        apiUrl={API_URL}
        rightSlot={<ProfileButton user={user} onClick={() => setShowProfile(true)} />}
      />

      {/* ── Context bar: shows selected course / student ── */}
      {(selectedCourseId || selectedUserId) && (
        <div
          className="flex items-center gap-4 px-6 py-2 text-xs"
          style={{ background: "#070c1b", borderBottom: "1px solid rgba(255,255,255,0.05)" }}
        >
          {selectedCourseId && (
            <span style={{ color: "rgba(255,255,255,0.28)" }}>
              Course:{" "}
              <span className="font-mono" style={{ color: "#7b96f9" }}>{selectedCourseId}</span>
            </span>
          )}
          {selectedUserId && (
            <span style={{ color: "rgba(255,255,255,0.28)" }}>
              Student:{" "}
              <span className="font-mono" style={{ color: "#7b96f9" }}>
                {selectedName || selectedUserId}
              </span>
            </span>
          )}
        </div>
      )}

      {/* ── Main layout ── */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        <Sidebar active={active} setActive={setActive} />
        <main style={{ flex: 1, overflowY: "auto", background: "#080d1a" }}>
          {panels[active]}
        </main>
      </div>
    </div>
  );
}

// ── Profile button (top-right corner) ────────────────────────────────────────

function ProfileButton({ user, onClick }) {
  const [hovered, setHovered] = useState(false);
  const configured = user?.canvas_configured;

  return (
    <div style={{ position: "relative", display: "inline-block" }}>
      <button
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display:         "flex",
          alignItems:      "center",
          gap:             8,
          backgroundColor: hovered ? "#1e293b" : "transparent",
          border:          "1px solid",
          borderColor:     hovered ? "#475569" : "#334155",
          borderRadius:    8,
          color:           "#e2e8f0",
          padding:         "5px 11px",
          cursor:          "pointer",
          fontSize:        13,
          fontWeight:      500,
          transition:      "background-color 0.15s, border-color 0.15s",
        }}
      >
        {/* Avatar circle with first letter of username */}
        <span style={{
          width:           26,
          height:          26,
          borderRadius:    "50%",
          backgroundColor: "#3b82f6",
          display:         "flex",
          alignItems:      "center",
          justifyContent:  "center",
          fontSize:        11,
          fontWeight:      700,
          color:           "#fff",
          flexShrink:      0,
        }}>
          {user?.username?.[0]?.toUpperCase() ?? "?"}
        </span>

        {user?.username}

        {/* Orange dot warning when Canvas credentials haven't been set yet */}
        {!configured && (
          <span
            title="Canvas credentials not configured"
            style={{
              width:           8,
              height:          8,
              borderRadius:    "50%",
              backgroundColor: "#f97316",
              flexShrink:      0,
            }}
          />
        )}
      </button>

      {/* Hover tooltip showing User ID */}
      {hovered && (
        <div style={{
          position:        "absolute",
          top:             "calc(100% + 6px)",
          right:           0,
          backgroundColor: "#1e293b",
          border:          "1px solid #334155",
          borderRadius:    6,
          padding:         "6px 12px",
          fontSize:        12,
          color:           "#94a3b8",
          whiteSpace:      "nowrap",
          pointerEvents:   "none",
          zIndex:          100,
          boxShadow:       "0 4px 12px rgba(0,0,0,0.4)",
        }}>
          User ID:{" "}
          <strong style={{ color: "#e2e8f0", fontFamily: "monospace" }}>
            #{user?.id}
          </strong>
          {!configured && (
            <div style={{ color: "#f97316", marginTop: 3 }}>
              ⚠ Canvas credentials not set
            </div>
          )}
        </div>
      )}
    </div>
  );
}
