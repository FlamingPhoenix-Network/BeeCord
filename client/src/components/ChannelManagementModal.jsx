import { useApp } from "../context/AppContext";
import { useEffect, useState } from "../router";

export default function ChannelManagementModal({
  serverId,
  categories,
  details,
  onClose,
}) {
  const {
    handleCreateChannel,
    updateChannel,
    deleteChannel,
    createCategory,
    updateCategory,
    deleteCategory,
  } = useApp();
  const [name, setName] = useState("");
  const [topic, setTopic] = useState("");
  const [type, setType] = useState("text");
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isCategory = details.kind === "category";
  const entity = details.entity;
  const editing = Boolean(entity);

  useEffect(() => {
    setName(entity?.name || "");
    setTopic(entity?.topic || "");
    setType(entity?.type || "text");
    setCategoryId(entity?.categoryId || details.categoryId || "");
    setError("");
  }, [entity?.id, details.kind, details.categoryId]);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isCategory) {
        if (editing) await updateCategory(serverId, entity.id, name);
        else await createCategory(serverId, name);
      } else if (editing) {
        await updateChannel(serverId, entity.id, { name, topic, type, categoryId });
      } else {
        await handleCreateChannel(serverId, { name, topic, type, categoryId });
      }
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete this ${isCategory ? "category" : "channel"}?`)) return;
    setBusy(true);
    setError("");
    try {
      if (isCategory) await deleteCategory(serverId, entity.id);
      else await deleteChannel(serverId, entity.id);
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const title = isCategory
    ? `${editing ? "Edit" : "Create"} category`
    : `${editing ? "Edit" : "Create"} channel`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="channel-modal-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6"
        role="dialog"
      >
        <header className="mb-5 flex items-center justify-between">
          <h2 id="channel-modal-title" className="text-lg font-semibold text-white">{title}</h2>
          <button type="button" aria-label="Close" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white" onClick={onClose}>×</button>
        </header>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-medium text-slate-300">
            {isCategory ? "Category name" : "Channel name"}
            <input
              className="input mt-1.5"
              maxLength={100}
              required
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={isCategory ? "e.g. Community" : "e.g. announcements"}
            />
          </label>
          {!isCategory && (
            <>
              <label className="block text-sm font-medium text-slate-300">
                Channel type
                <select className="input mt-1.5" value={type} onChange={(event) => setType(event.target.value)}>
                  <option value="text">Text channel</option>
                  <option value="voice">Voice channel</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-300">
                Category
                <select className="input mt-1.5" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                  <option value="">No category</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-slate-300">
                Topic <span className="font-normal text-slate-500">optional</span>
                <textarea
                  className="input mt-1.5 min-h-20 resize-y"
                  maxLength={500}
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="What is this channel for?"
                />
              </label>
            </>
          )}
          {error && <p role="alert" className="rounded-lg bg-red-950/60 p-3 text-sm text-red-200">{error}</p>}
          <footer className="flex flex-wrap justify-between gap-2 border-t border-slate-800 pt-4">
            {editing ? (
              <button type="button" className="rounded-lg px-3 py-2 text-sm text-red-300 transition-colors hover:bg-red-950/50" disabled={busy} onClick={handleDelete}>
                Delete {isCategory ? "category" : "channel"}
              </button>
            ) : <span />}
            <div className="ml-auto flex gap-2">
              <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>Cancel</button>
              <button className="btn-primary" disabled={busy || !name.trim()}>
                {busy ? "Saving…" : editing ? "Save changes" : "Create"}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
