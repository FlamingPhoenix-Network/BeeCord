import { useApp } from "../context/AppContext";

export default function Message({ message, me, canModerate = false, onDelete }) {
  const { setProfileUserId } = useApp();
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
    <div className={`flex max-w-[85%] gap-3 sm:max-w-[70%] ${isOwn ? "ml-auto" : ""} animate-in fade-in slide-in-from-left-4 duration-200`}>
      {!isOwn && (
        <button
          type="button"
          aria-label={`View ${message.displayName || message.username}'s profile`}
          onClick={() => setProfileUserId(message.userId)}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-700 text-xs font-semibold text-slate-200 ring-1 ring-slate-600 transition-colors hover:ring-amber-400"
        >
          {message.avatarUrl && <img src={message.avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => event.currentTarget.remove()} />}
          {message.displayName?.charAt(0).toUpperCase() || message.username.charAt(0).toUpperCase()}
        </button>
      )}
      <div className="flex flex-col min-w-0">
        <div className="flex items-baseline gap-2 mb-1">
          {!isOwn && (
            <>
              <button
                type="button"
                className="text-left text-sm font-semibold text-slate-200 hover:text-amber-200"
                onClick={() => setProfileUserId(message.userId)}
              >
                {message.displayName || message.username}
              </button>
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
