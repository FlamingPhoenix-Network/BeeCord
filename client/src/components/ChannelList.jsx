import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useEffect, useState } from "../router";
import { get } from "../api";

export default function ChannelList() {
  const {
    channels,
    setChannels,
    selectedChannelId,
    setSelectedChannelId,
    servers,
    createInvite,
  } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const [inviteLink, setInviteLink] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [channelError, setChannelError] = useState("");

  const inDM = location.pathname.startsWith("/dm/");
  const sid = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];
  const server = servers.find((item) => item.id === sid);

  useEffect(() => {
    if (!sid) return;
    let active = true;
    setChannelError("");
    setChannels([]);
    get(`/servers/${sid}/channels`)
      .then((list) => {
        if (!active) return;
        setChannels(list);
        const preferred = list.find((channel) => channel.type === "text") || list[0];
        setSelectedChannelId((current) => (
          current && list.some((channel) => channel.id === current)
            ? current
            : preferred?.id || null
        ));
      })
      .catch((error) => {
        if (active) setChannelError(error.message);
      });
    return () => {
      active = false;
    };
  }, [sid, setChannels, setSelectedChannelId, socket]);

  useEffect(() => {
    if (!socket || !selectedChannelId) return;
    const join = () => socket.emit("join_channel", selectedChannelId);
    if (socket.connected) join();
    socket.on("connect", join);
    return () => socket.off("connect", join);
  }, [socket, selectedChannelId]);

  async function handleCreateInvite() {
    setInviteError("");
    try {
      const invite = await createInvite(sid);
      const link = `${window.location.origin}${window.location.pathname}#/invite/${invite.code}`;
      setInviteLink(link);
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        setInviteError("Copy the invite link shown below.");
      }
    } catch (error) {
      setInviteError(error.message);
    }
  }

  if (!sid) return null;

  return (
    <aside className={`w-64 flex-shrink-0 border-r border-slate-800 bg-discord-sidebar flex flex-col ${inDM ? "hidden" : ""}`}>
      <div className="px-3 py-3 flex items-center gap-2 border-b border-slate-800">
        <div className="w-7 h-7 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold">#</div>
        <span className="text-sm font-semibold truncate flex-1">Channels</span>
        {["owner", "admin", "moderator"].includes(server?.currentRole) && (
          <button onClick={handleCreateInvite} className="btn-ghost px-2 py-1 text-xs" title="Create invite">Invite</button>
        )}
      </div>
      {(inviteLink || inviteError) && (
        <div className="border-b border-slate-800 px-3 py-2 text-xs">
          {inviteLink && <p className="break-all text-bee-300">{inviteLink}</p>}
          {inviteError && <p role="alert" className="mt-1 text-red-300">{inviteError}</p>}
        </div>
      )}
      {channelError && <p role="alert" className="px-3 py-2 text-xs text-red-300">{channelError}</p>}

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
