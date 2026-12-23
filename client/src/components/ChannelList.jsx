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
  const [channelsLoading, setChannelsLoading] = useState(false);

  const inDM = location.pathname.startsWith("/dm/");
  const sid = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];
  const server = servers.find((item) => item.id === sid);

  useEffect(() => {
    if (!sid) return;
    let active = true;
    setChannelsLoading(true);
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
      })
      .finally(() => {
        if (active) setChannelsLoading(false);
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
    <aside className={`hidden w-60 flex-shrink-0 flex-col border-r border-slate-800/80 bg-slate-900/70 md:flex ${inDM ? "md:hidden" : ""}`}>
      <div className="border-b border-slate-800/80 px-4 py-4">
        <p className="truncate text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">Server</p>
        <div className="mt-2 flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-sm font-bold text-amber-300">
            {server?.name?.charAt(0).toUpperCase() || "#"}
          </div>
          <span className="truncate text-sm font-semibold text-slate-100">{server?.name || "Loading server…"}</span>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Channels</span>
        {["owner", "admin", "moderator"].includes(server?.currentRole) && (
            <button onClick={handleCreateInvite} className="ml-auto rounded-lg px-2.5 py-1 text-xs font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-amber-200" title="Create invite">Invite</button>
        )}
        </div>
      </div>
      {(inviteLink || inviteError) && (
        <div className="border-b border-slate-800 px-3 py-2 text-xs">
          {inviteLink && <p className="break-all text-bee-300">{inviteLink}</p>}
          {inviteError && <p role="alert" className="mt-1 text-red-300">{inviteError}</p>}
        </div>
      )}
      {channelError && <p role="alert" className="px-3 py-2 text-xs text-red-300">{channelError}</p>}

      <div className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {channelsLoading && <p className="px-3 py-3 text-xs text-slate-500">Loading channels…</p>}
        {channels.map((channel) => {
          const active = channel.id === selectedChannelId;
          return (
            <button
              key={channel.id}
              onClick={() => {
                setSelectedChannelId(channel.id);
                socket.emit("join_channel", channel.id);
              }}
              className={`flex w-full items-center gap-3 rounded-xl border-l-2 px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${active ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-transparent text-slate-400 hover:bg-slate-800/80 hover:text-white"}`}
            >
              <div className="w-5 h-5 rounded-sm bg-slate-600 flex items-center justify-center text-[10px] text-white">#</div>
              <span className="truncate">{channel.name}</span>
            </button>
          );
        })}
        {!channelsLoading && !channelError && channels.length === 0 && (
          <p className="px-3 py-3 text-xs leading-relaxed text-slate-500">No channels yet. Create one to start a conversation.</p>
        )}
      </div>
    </aside>
  );
}
