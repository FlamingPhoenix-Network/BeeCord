import { useApp } from "../context/AppContext";
import { useState } from "react";

export default function CreateServerModal({ open, onClose }) {
  const { handleCreateServer } = useApp();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="w-full max-w-md bg-discord-sidebar rounded-xl border border-slate-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Create a server</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1 uppercase font-semibold">Server name</label>
            <input
              className="input w-full"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. The Hive"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1 uppercase font-semibold">Description (optional)</label>
            <input
              className="input w-full"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="What is this server about?"
            />
          </div>
          <p className="text-xs text-slate-500">
            Only you can create servers for now. Invite friends to buzz together.
          </p>
        </div>
        <div className="px-6 py-4 border-t border-slate-800 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-slate-300 hover:text-white hover:bg-slate-800 transition-colors">
            Cancel
          </button>
          <button
            onClick={async () => {
              setSubmitting(true);
              setError("");
              try {
                await handleCreateServer({ name, description: desc });
              } catch (requestError) {
                setError(requestError.message);
              } finally {
                setSubmitting(false);
              }
            }}
            disabled={!name.trim() || submitting}
            className="btn-primary px-4 py-2"
          >
            {submitting ? "Creating…" : "Create server"}
          </button>
          {error && <p role="alert" className="self-center text-sm text-red-300">{error}</p>}
        </div>
      </div>
    </div>
  );
}
