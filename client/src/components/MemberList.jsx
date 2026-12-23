import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

export default function MemberList() {
  const { servers, user } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const [members, setMembers] = useState([]);

  const inDM = location.pathname.startsWith("/dm/");
  const serverId = location.pathname.match(/\/servers\/([^/]+)/)?.[1];
  const server = servers.find((s) => s.id === serverId);

  useEffect(() => {
    if (!socket) return;
    socket.on("users", (list) => setMembers(list));
    return () => socket.off("users");
  }, [socket]);

  if (inDM || !server) return null;

  return (
    <aside className="w-80 flex-shrink-0 border-l border-slate-800 bg-discord-sidebar flex flex-col">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-bee-500 flex items-center justify-center text-[10px] font-bold">🐝</div>
          <div>
            <div className="font-semibold text-sm">{server?.name || "Server"}</div>
            <div className="text-xs text-slate-400">{server?.memberIds?.length || 0} members</div>
          </div>
        </div>
        <button className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors" title="Settings">
          ⚙️
        </button>
      </div>

      <div className="px-3 py-2 border-b border-slate-800">
        <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-2">ONLINE</div>
        <div className="space-y-1" id="member-list">
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm hover:bg-slate-800/50 cursor-pointer transition-colors group">
              <div className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-semibold group-hover:scale-105 transition-transform">
                {m.username.charAt(0).toUpperCase()}
              </div>
              <span className="text-slate-200 truncate group-hover:text-white">{m.username}</span>
              <span className="w-2 h-2 rounded-full bg-bee-500"></span>
            </div>
          ))}
          {members.length === 0 && (
            <div className="text-[10px] text-slate-500 italic px-2">No members online</div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2">
        <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-3">VOICE CHANNELS</div>
        <div className="space-y-1">
          <div className="flex items-center gap-2 px-2 py-2 rounded-lg bg-slate-800/50 text-sm text-slate-300">
            <span className="w-5 h-5 rounded-sm bg-slate-600 flex items-center justify-center text-[10px]">🔊</span>
            <span className="truncate">General</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
