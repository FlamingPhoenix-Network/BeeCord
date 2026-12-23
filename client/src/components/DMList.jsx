import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useEffect, useState } from "react";

export default function DMList() {
  const { dms, selectDM, user, handleCreateDM } = useApp();
  const socket = useSocket();
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [error, setError] = useState("");

  async function startDM(userId) {
    setError("");
    try {
      await handleCreateDM(userId);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => {
    if (!socket) return;
    const handleUsers = (list) => {
      setOnlineUsers(list.filter((u) => u.id !== (user?.id || "demo")));
    };
    socket.on("users", handleUsers);
    if (socket.connected) socket.emit("get_presence");
    return () => socket.off("users", handleUsers);
  }, [socket, user]);

  const me = user?.id || "demo";

  return (
    <div className="flex flex-col h-full bg-discord-bg">
      <header className="px-4 py-3 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-slate-700 flex items-center justify-center text-white font-semibold">💬</div>
          <div>
            <div className="font-semibold">Direct Messages</div>
            <div className="text-xs text-slate-400">Your private conversations</div>
          </div>
        </div>
      </header>

      <div className="px-4 py-3 border-b border-slate-800">
        <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-3">DIRECT MESSAGES</div>
        <div className="space-y-1">
          {dms.map((dm) => {
            const otherId = dm.userIds.find((id) => id !== me);
            const other = onlineUsers.find((u) => u.id === otherId) || { username: "User", displayName: "User" };
            return (
              <button
                key={dm.id}
                onClick={() => selectDM(dm.id)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-slate-800/50"
              >
                <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                  {other.username.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-200 truncate">{other.displayName || other.username}</div>
                  <div className="text-xs text-slate-500 truncate">Direct message</div>
                </div>
                <span className="w-2 h-2 rounded-full bg-bee-500"></span>
              </button>
            );
          })}
          {dms.length === 0 && (
            <div className="text-[10px] text-slate-500 italic px-3 py-2">No direct messages yet.</div>
          )}
        </div>
      </div>

      <div className="px-4 py-3 border-b border-slate-800">
        <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-3">ONLINE FRIENDS</div>
        {error && <p role="alert" className="mb-2 text-xs text-red-300">{error}</p>}
        <div className="space-y-1">
          {onlineUsers.map((u) => (
            <button
              key={u.id}
              onClick={() => startDM(u.id)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-slate-800/50"
            >
              <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold shrink-0">
                {u.username.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-slate-200 truncate">{u.displayName || u.username}</div>
                <div className="text-xs text-bee-500">Online</div>
              </div>
              <span className="w-2 h-2 rounded-full bg-bee-500"></span>
            </button>
          ))}
          {onlineUsers.length === 0 && (
            <div className="text-[10px] text-slate-500 italic px-3 py-2">No one online.</div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-center text-slate-500 text-sm">
        Select a conversation to start a direct message.
      </div>
    </div>
  );
}
