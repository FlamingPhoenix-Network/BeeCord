import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useParams } from "react-router-dom";
import { useEffect } from "react";
import { get } from "../api";

export default function ChannelList() {
  const {
    channels,
    setChannels,
    selectedChannelId,
    setSelectedChannelId,
  } = useApp();
  const socket = useSocket();
  const { serverId } = useParams();
  const location = useLocation();

  const inDM = location.pathname.startsWith("/dm/");
  const sid = serverId;

  useEffect(() => {
    if (!sid) return;
    (async () => {
      try {
        const list = await get(`/api/servers/${sid}/channels`);
        setChannels(list);
        if (list.length && !selectedChannelId) {
          const text = list.find((c) => c.type === "text") || list[0];
          setSelectedChannelId(text.id);
          socket.emit("join_channel", text.id);
        }
      } catch (e) {
        console.error(e);
      }
    })();
  }, [sid, setChannels, selectedChannelId, socket]);

  useEffect(() => {
    if (!socket || !selectedChannelId) return;
    socket.emit("join_channel", selectedChannelId);
  }, [socket, selectedChannelId]);

  if (!sid) return null;

  return (
    <aside className={`w-64 flex-shrink-0 border-r border-slate-800 bg-discord-sidebar flex flex-col ${inDM ? "hidden" : ""}`}>
      <div className="px-3 py-3 flex items-center gap-2 border-b border-slate-800">
        <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold">#</div>
        <span className="text-sm font-semibold truncate flex-1">Channels</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {channels.map((channel) => {
          const active = channel.id === selectedChannelId;
          return (
            <button
              key={channel.id}
              onClick={() => {
                setSelectedChannelId(channel.id);
                socket.emit("join_channel", channel.id);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${active ? "bg-slate-800/50 text-bee-400" : "text-slate-300 hover:bg-slate-800/50 hover:text-white"} border-l-2 border-transparent ${active ? "border-bee-500" : ""}`}
            >
              <div className="w-5 h-5 rounded-sm bg-slate-600 flex items-center justify-center text-[10px] text-white">#</div>
              <span className="truncate">{channel.name}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
