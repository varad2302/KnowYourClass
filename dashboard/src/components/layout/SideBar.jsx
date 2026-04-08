import { Activity, BookOpen, Users, Search, Plus, Edit3, Trash2, Database, FileText } from "lucide-react";


const NAV = [
  { id: "health",   icon: Activity, label: "Health Check",    group: "Server" },
  { id: "courses",  icon: BookOpen, label: "Courses",         group: "Canvas" },
  { id: "students", icon: Users,    label: "List Students",   group: "Cache"  },
  { id: "summary",  icon: Search,   label: "Get Summary",     group: "Cache"  },
  { id: "bulk",     icon: Database,  label: "Bulk Populate",   group: "Cache" },
  { id: "create",   icon: Plus,     label: "Create / Upsert", group: "Cache"  },
  { id: "patch",    icon: Edit3,    label: "Patch Record",    group: "Cache"  },
  { id: "delete",   icon: Trash2,   label: "Delete Record",   group: "Cache"  },
  { id: "documents",icon: FileText, label: "Documents",     group: "Content" },
];

const GROUPS = [...new Set(NAV.map((n) => n.group))];

export default function Sidebar({ active, setActive }) {
  return (
    <aside
      className="w-56 shrink-0 flex flex-col py-6 gap-1"
      style={{ background: "#060b18", borderRight: "1px solid rgba(255,255,255,0.05)" }}
    >
      {GROUPS.map((group) => (
        <div key={group} className="mb-2">
          <p
            className="px-5 mb-1 text-[10px] font-semibold tracking-widest uppercase"
            style={{ color: "rgba(255,255,255,0.22)" }}
          >
            {group}
          </p>
          {NAV.filter((n) => n.group === group).map(({ id, icon: Icon, label }) => {
            const isActive = active === id;
            return (
              <button
                key={id}
                onClick={() => setActive(id)}
                className="w-full flex items-center gap-3 px-5 py-2.5 text-sm text-left transition-all duration-150"
                style={{
                  background:   isActive ? "rgba(79,110,247,0.1)" : "transparent",
                  color:        isActive ? "#7b96f9" : "rgba(255,255,255,0.42)",
                  fontWeight:   isActive ? "500" : "400",
                  borderRight:  isActive ? "2px solid #4f6ef7" : "2px solid transparent",
                }}
              >
                <Icon size={15} />
                {label}
              </button>
            );
          })}
        </div>
      ))}
    </aside>
  );
}
