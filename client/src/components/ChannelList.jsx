import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useEffect, useState } from "../router";
import { get } from "../api";
import ChannelManagementModal from "./ChannelManagementModal";

export default function ChannelList() {
  const {
    channels,
    setChannels,
    categories,
    setCategories,
    selectedChannelId,
    setSelectedChannelId,
    servers,
    createInvite,
    channelPanelOpen,
    setChannelPanelOpen,
  } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const [inviteLink, setInviteLink] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [channelError, setChannelError] = useState("");
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [modal, setModal] = useState(null);

  const inDM = location.pathname.startsWith("/dm/");
  const sid = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];
  const server = servers.find((item) => item.id === sid);
  const selectedChannelType = channels.find((channel) => channel.id === selectedChannelId)?.type;

  useEffect(() => {
    if (!sid) return;
    let active = true;
    setChannelsLoading(true);
    setChannelError("");
    setChannels([]);
    const loadStructure = async (showLoading = false) => {
      if (showLoading) setChannelsLoading(true);
      try {
        const [channelList, categoryList] = await Promise.all([
          get(`/servers/${sid}/channels`),
          get(`/servers/${sid}/categories`),
        ]);
        if (!active) return;
        setChannels(channelList);
        setCategories(categoryList);
        setCollapsed((previous) => Object.fromEntries(
          Object.entries(previous).filter(([key]) => (
            key === "uncategorized" || categoryList.some((category) => category.id === key)
          ))
        ));
        const preferred = channelList.find((channel) => channel.type === "text") || channelList[0];
        setSelectedChannelId((current) => (
          current && channelList.some((channel) => channel.id === current)
            ? current
            : preferred?.id || null
        ));
      } catch (error) {
        if (active) setChannelError(error.message);
      } finally {
        if (active && showLoading) setChannelsLoading(false);
      }
    };
    const structureUpdated = ({ serverId }) => {
      if (serverId === sid) loadStructure();
    };
    loadStructure(true);
    socket.on("server_structure_updated", structureUpdated);
    return () => {
      active = false;
      socket.off("server_structure_updated", structureUpdated);
    };
  }, [sid, setChannels, setCategories, setSelectedChannelId, socket]);

  useEffect(() => {
    if (!socket || !selectedChannelId || selectedChannelType !== "text") return;
    const join = () => socket.emit("join_channel", selectedChannelId);
    if (socket.connected) join();
    socket.on("connect", join);
    return () => {
      socket.off("connect", join);
      socket.emit("leave_channel", selectedChannelId);
    };
  }, [socket, selectedChannelId, selectedChannelType]);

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

  const channelGroups = [
    { id: null, name: "Channels", channels: channels.filter((channel) => !channel.categoryId) },
    ...categories.map((category) => ({
      ...category,
      channels: channels.filter((channel) => channel.categoryId === category.id),
    })),
  ];

  return (
    <>
      {!inDM && channelPanelOpen && (
        <button
          aria-label="Close channel list"
          className="absolute inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setChannelPanelOpen(false)}
        />
      )}
      <aside className={`${
        inDM ? "hidden" : channelPanelOpen
          ? "absolute inset-y-0 left-0 z-40 flex w-64 flex-shrink-0 flex-col border-r border-slate-800/80 bg-discord-sidebar shadow-2xl md:relative md:inset-auto md:z-auto md:w-60 md:shadow-none"
          : "hidden w-60 flex-shrink-0 flex-col border-r border-slate-800/80 bg-discord-sidebar md:flex"
      }`}>
        <div className="border-b border-slate-800/80 px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-400/10 text-sm font-bold text-amber-300">
              {server?.name?.charAt(0).toUpperCase() || "#"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Server</p>
              <h2 className="truncate text-sm font-semibold text-slate-100">{server?.name || "Loading server…"}</h2>
            </div>
            <button
              type="button"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white md:hidden"
              aria-label="Close channel list"
              onClick={() => setChannelPanelOpen(false)}
            >×</button>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setModal({ kind: "channel", categoryId: "" })}
              className="flex-1 rounded-lg bg-slate-800/80 px-2 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >+ Channel</button>
            <button
              type="button"
              onClick={() => setModal({ kind: "category" })}
              className="flex-1 rounded-lg bg-slate-800/80 px-2 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >+ Category</button>
            {["owner", "admin", "moderator"].includes(server?.currentRole) && (
              <button
                type="button"
                onClick={handleCreateInvite}
                className="rounded-lg bg-slate-800/80 px-2 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
                title="Create invite"
              >Invite</button>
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

        <div className="flex-1 space-y-2 overflow-y-auto px-2 py-3">
          {channelsLoading && <p className="px-3 py-3 text-xs text-slate-500">Loading channels…</p>}
          {channelGroups.map((group) => (
            <section key={group.id || "uncategorized"}>
              <div className="group flex items-center gap-1 px-1">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-1 text-left text-[11px] font-bold uppercase tracking-wide text-slate-400 hover:text-slate-200"
                  aria-expanded={!collapsed[group.id || "uncategorized"]}
                  onClick={() => setCollapsed((previous) => ({
                    ...previous,
                    [group.id || "uncategorized"]: !previous[group.id || "uncategorized"],
                  }))}
                >
                  <span className="w-3 text-[10px]">{collapsed[group.id || "uncategorized"] ? "›" : "⌄"}</span>
                  <span className="truncate">{group.name}</span>
                </button>
                {group.id && (
                  <button
                    type="button"
                    className="rounded px-1.5 py-0.5 text-slate-500 hover:bg-slate-700 hover:text-white"
                    aria-label={`Add channel to ${group.name}`}
                    title={`Add channel to ${group.name}`}
                    onClick={() => setModal({ kind: "channel", categoryId: group.id })}
                  >+</button>
                )}
                {group.id && (
                  <button
                    type="button"
                    className="rounded px-1.5 py-0.5 text-slate-500 hover:bg-slate-700 hover:text-white"
                    aria-label={`Edit ${group.name}`}
                    title={`Edit ${group.name}`}
                    onClick={() => setModal({ kind: "category", entity: group })}
                  >···</button>
                )}
              </div>
              {!collapsed[group.id || "uncategorized"] && (
                <div className="mt-1 space-y-0.5">
                  {group.channels.map((channel) => {
                    const active = channel.id === selectedChannelId;
                    return (
                      <div
                        key={channel.id}
                        className={`group flex items-center rounded-md ${
                          active ? "bg-slate-700/80 text-white" : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChannelId(channel.id);
                            setChannelPanelOpen(false);
                          }}
                          aria-current={active ? "page" : undefined}
                          className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm"
                        >
                          <span className={`w-4 shrink-0 text-center text-base leading-none ${active ? "text-slate-200" : "text-slate-500"}`}>
                            {channel.type === "voice" ? "◖" : "#"}
                          </span>
                          <span className="truncate">{channel.name}</span>
                        </button>
                        <button
                          type="button"
                          className="mr-1 rounded p-1 text-slate-500 opacity-0 transition-opacity hover:bg-slate-600 hover:text-white focus:opacity-100 group-hover:opacity-100"
                          aria-label={`Edit ${channel.name}`}
                          title={`Edit ${channel.name}`}
                          onClick={() => setModal({ kind: "channel", entity: channel })}
                        >···</button>
                      </div>
                    );
                  })}
                  {!group.channels.length && (
                    <p className="px-7 py-1 text-xs text-slate-600">No channels</p>
                  )}
                </div>
              )}
            </section>
          ))}
          {!channelsLoading && !channelError && channels.length === 0 && categories.length === 0 && (
            <p className="px-3 py-3 text-xs leading-relaxed text-slate-500">Create a channel or category to start your server.</p>
          )}
        </div>
      </aside>
      {modal && (
        <ChannelManagementModal
          serverId={sid}
          categories={categories}
          details={modal}
          onClose={() => setModal(null)}
        />
      )}
    </>
  );
}
