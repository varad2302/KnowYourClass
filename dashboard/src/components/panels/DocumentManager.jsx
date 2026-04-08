import { useState, useEffect } from "react";
import { api } from "../../api/client";
import { UploadCloud, CheckCircle, FileText, Trash2, Eye, X } from "lucide-react";

export default function DocumentManager() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [viewDoc, setViewDoc] = useState(null);
  const [editText, setEditText] = useState("");

  const fetchDocs = async () => {
    setLoading(true);
    try {
      const res = await api.listDocuments();
      setDocs(res.data.documents);
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, []);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const fd = new FormData();
    fd.append("file", file);

    setUploading(true);
    setError(null);
    try {
      await api.uploadDocument(fd);
      fetchDocs();
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    } finally {
      setUploading(false);
      e.target.value = null; // reset input
    }
  };

  const handleStatusChange = async (docId, newStatus) => {
    try {
      await api.updateDocument(docId, { status: newStatus });
      setDocs((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, status: newStatus } : d))
      );
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    }
  };

  const handleDelete = async (docId) => {
    try {
      await api.deleteDocument(docId);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    }
  };

  const handleUpdateText = async () => {
    if (!viewDoc) return;
    try {
      await api.updateDocument(viewDoc.id, { topic_summary: editText });
      setDocs((prev) => prev.map((d) => d.id === viewDoc.id ? { ...d, topic_summary: editText } : d));
      setViewDoc(null);
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    }
  };

  return (
    <div className="p-8" style={{ maxWidth: "800px" }}>
      <div className="flex items-center gap-3 mb-6">
        <FileText size={20} style={{ color: "#7b96f9" }} />
        <h2 className="text-xl font-semibold">Course Documents</h2>
      </div>

      <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.4)" }}>
        Upload documents (PDF, DOCX, PPTX, TXT) and mark them as "taught" or "currently teaching". 
        These documents will be used as context to generate personalized questions for students.
      </p>

      {error && (
        <div className="mb-4 p-3 bg-red-900/30 border border-red-500/50 rounded text-red-300 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Loading documents...</div>
      ) : (
        <div className="space-y-3 mb-6">
          {docs.length === 0 ? (
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>No documents uploaded yet.</p>
          ) : (
            docs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between p-4 rounded-lg"
                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}
              >
                <div>
                  <h3 className="font-medium text-sm text-gray-200">{doc.filename}</h3>
                  <p className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.3)" }}>
                    Uploaded: {new Date(doc.created_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    onClick={() => { setViewDoc(doc); setEditText(doc.topic_summary); }}
                    className="p-1.5 rounded hover:bg-white/5 text-gray-400 hover:text-blue-400 transition"
                    title="View Topics"
                  >
                    <Eye size={16} />
                  </button>

                  <select
                    value={doc.status}
                    onChange={(e) => handleStatusChange(doc.id, e.target.value)}
                    className="text-xs px-2 py-1.5 rounded outline-none"
                    style={{ background: "#111827", border: "1px solid #374151", color: "#d1d5db" }}
                  >
                    <option value="unread">Unread</option>
                    <option value="taught">Taught in class</option>
                    <option value="currently_teaching">Currently Teaching</option>
                  </select>
                  {doc.status !== "unread" && <CheckCircle size={16} className="text-green-500" />}

                  <button
                    onClick={() => handleDelete(doc.id)}
                    className="p-1.5 rounded hover:bg-white/5 text-gray-400 hover:text-red-400 transition"
                    title="Delete Document"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Upload Button */}
      <div className="relative inline-block">
        <input
          type="file"
          accept=".pdf,.docx,.txt,.pptx"
          onChange={handleUpload}
          disabled={uploading}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        />
        <button
          disabled={uploading}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-medium transition"
          style={{ background: "#4f6ef7", opacity: uploading ? 0.7 : 1 }}
        >
          <UploadCloud size={16} />
          {uploading ? "Uploading & Extracting..." : "Upload New Document"}
        </button>
      </div>

      {/* Modal Popup for Viewing/Editing Topics */}
      {viewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0f172a] border border-gray-700 rounded-xl shadow-2xl w-full max-w-2xl flex flex-col" style={{ maxHeight: "85vh" }}>
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <h3 className="font-semibold text-gray-200">Generated Topics: {viewDoc.filename}</h3>
              <button onClick={() => setViewDoc(null)} className="text-gray-400 hover:text-white transition p-1">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto flex-1">
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="w-full h-full min-h-[400px] p-3 rounded-lg bg-[#1e293b] border border-gray-600 text-sm text-gray-200 focus:outline-none focus:border-blue-500 font-mono resize-none"
              />
            </div>
            
            <div className="flex justify-end p-4 border-t border-gray-700 gap-3">
              <button 
                onClick={() => setViewDoc(null)}
                className="px-4 py-2 rounded text-sm text-gray-300 hover:bg-gray-800 transition"
              >
                Cancel
              </button>
              <button 
                onClick={handleUpdateText}
                disabled={editText === viewDoc.topic_summary}
                className="px-4 py-2 rounded text-sm text-white font-medium transition"
                style={{
                  background: "#4f6ef7",
                  opacity: editText === viewDoc.topic_summary ? 0.5 : 1,
                  cursor:  editText === viewDoc.topic_summary ? "not-allowed" : "pointer"
                }}
              >
                Update Text
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
