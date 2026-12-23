export default function Message({ message, me, canModerate = false, onDelete }) {
  const isOwn = message.userId === me;
  const time = message.createdAt ? relativeTime(new Date(message.createdAt)) : "";

  function relativeTime(date) {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 10) return "just now";
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  return (
    <div className={`flex gap-3 max-w-[70%] ${isOwn ? "ml-auto" : ""} animate-in fade-in slide-in-from-left-4 duration-200`}>
      {!isOwn && (
        <div className="w-8 h-8 rounded-full bg-slate-700 flex-shrink-0 flex items-center justify-center text-[10px] font-semibold shrink-0">
          {message.username.charAt(0).toUpperCase()}
        </div>
      )}
      <div className="flex flex-col min-w-0">
        <div className="flex items-baseline gap-2 mb-1">
          {!isOwn && (
            <>
              <span className="text-sm font-semibold text-slate-200">{message.username}</span>
              <span className="text-xs text-slate-500">{time}</span>
            </>
          )}
          {onDelete && (isOwn || canModerate) && (
            <button
              type="button"
              onClick={onDelete}
              className="ml-auto text-xs text-slate-500 hover:text-red-300"
              aria-label={`Delete message from ${message.username}`}
            >
              Delete
            </button>
          )}
        </div>
        <div className={isOwn ? "text-right" : ""}>
          <div
            className={`inline-block rounded-xl px-3 py-2 text-sm whitespace-pre-wrap break-words max-w-full ${
              isOwn ? "bg-bee-500 text-white" : "bg-slate-800 border border-slate-700 text-slate-200"
            }`}
          >
            {message.content}
          </div>
          {isOwn && <span className="text-xs text-slate-500 mt-0.5 block">{time}</span>}
        </div>
      </div>
    </div>
  );
}
