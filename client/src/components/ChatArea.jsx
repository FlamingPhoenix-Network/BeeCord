import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useEffect, useState, useRef } from "../router";
import { del, get } from "../api";
import Message from "./Message";
import VoiceChannel from "./VoiceChannel";

export default function ChatArea() {
  const {
    user,
    servers,
    channels,
    dms,
    selectedChannelId,
    selectedDMId,
    setChannelPanelOpen,
    setMemberPanelOpen,
  } = useApp();
  const socket = useSocket();
  const location = useLocation();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const [sendError, setSendError] = useState("");
  const messagesEndRef = useRef(null);

  const isDM = location.pathname.startsWith("/dm/");
  const serverId = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];
  const server = servers.find((item) => item.id === serverId);
  const activeChannel = channels.find((c) => c.id === selectedChannelId);
  const canModerate = Boolean(activeChannel?.permissions?.manageMessages);
  const activeDM = dms.find((d) => d.id === selectedDMId);

  useEffect(() => {
    let active = true;
    setMessages([]);
    setSendError("");

    if (isDM) {
      if (!selectedDMId) return () => { active = false; };
      get(`/dms/${selectedDMId}/messages`)
        .then((list) => {
          if (active) setMessages(list);
        })
        .catch((error) => {
          if (active) setSendError(error.message);
        });
    } else {
      if (!selectedChannelId || activeChannel?.type === "voice") return () => { active = false; };
      get(`/channels/${selectedChannelId}/messages`)
        .then((list) => {
          if (active) setMessages(list);
        })
        .catch((error) => {
          if (active) setSendError(error.message);
        });
    }
    return () => { active = false; };
  }, [isDM, selectedChannelId, selectedDMId, activeChannel?.type]);

  // socket listeners
  useEffect(() => {
    if (!socket) return;
    const handleNewMessage = (msg) => {
      if (!isDM && msg.channelId === selectedChannelId) {
        setMessages((prev) => [...prev, msg]);
      }
    };
    const handleNewDMMessage = ({ dmId, message }) => {
      if (isDM && dmId === selectedDMId) {
        setMessages((prev) => [...prev, message]);
      }
    };
    const handleDeletedMessage = ({ channelId, messageId }) => {
      if (channelId === selectedChannelId) {
        setMessages((previous) => previous.filter((message) => message.id !== messageId));
      }
    };
    const handleTypingEvent = ({ channelId, userId, username, displayName }) => {
      if (!isDM && channelId === selectedChannelId && userId !== user?.id) {
        setTypingUsers((prev) => {
          const next = prev.filter((u) => u.userId !== userId);
          next.push({ userId, username: displayName || username });
          return next;
        });
        setTimeout(() => {
          setTypingUsers((prev) => prev.filter((u) => u.userId !== userId));
        }, 2000);
      }
    };
    const joinConversation = () => {
      if (isDM && selectedDMId) socket.emit("join_dm", selectedDMId);
      if (!isDM && selectedChannelId && activeChannel?.type === "text") {
        socket.emit("join_channel", selectedChannelId);
      }
    };
    socket.on("new_message", handleNewMessage);
    socket.on("new_dm_message", handleNewDMMessage);
    socket.on("message_deleted", handleDeletedMessage);
    socket.on("typing", handleTypingEvent);
    socket.on("connect", joinConversation);
    if (socket.connected) joinConversation();
    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("new_dm_message", handleNewDMMessage);
      socket.off("message_deleted", handleDeletedMessage);
      socket.off("typing", handleTypingEvent);
      socket.off("connect", joinConversation);
    };
  }, [socket, isDM, selectedChannelId, selectedDMId, activeChannel?.type, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim()) return;
    setSendError("");
    setSending(true);
    let sent = false;
    try {
      if (isDM) {
        if (!selectedDMId) return;
        if (!activeDM) throw new Error("This conversation is unavailable");
        const result = await socket.timeout(5000).emitWithAck("send_dm", {
          dmId: selectedDMId,
          content: input,
        });
        if (result?.error) throw new Error(result.error);
      } else {
        if (!selectedChannelId) throw new Error("Select a channel before sending a message");
        if (activeChannel?.type !== "text") throw new Error("Select a text channel before sending a message");
        const result = await socket.timeout(5000).emitWithAck("send_message", {
          channelId: selectedChannelId,
          content: input,
        });
        if (result?.error) throw new Error(result.error);
      }
      sent = true;
    } catch (error) {
      setSendError(error.message);
    } finally {
      if (sent) setInput("");
      setSending(false);
    }
  }

  async function handleDeleteMessage(message) {
    try {
      await del(`/channels/${selectedChannelId}/messages/${message.id}`);
    } catch (error) {
      setSendError(error.message);
    }
  }

  function handleTyping() {
    if (!isDM && selectedChannelId && activeChannel?.type === "text" && socket) {
      socket.emit("typing", {
        channelId: selectedChannelId,
      });
    }
  }

  if (isDM && !selectedDMId) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-discord-bg">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800/80 bg-[#191c23] px-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-white font-semibold">DM</div>
            <div>
              <div className="font-semibold">Direct Messages</div>
              <div className="text-xs text-slate-400">Select a conversation</div>
            </div>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-8 text-slate-500 text-sm">
          Open a direct message from the server list to start chatting.
        </div>
      </div>
    );
  }

  if (!isDM && !selectedChannelId) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-discord-bg">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#191c23] px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/10 font-semibold text-amber-300">#</div>
            <div>
              <div className="font-semibold">Select a channel</div>
              <div className="text-xs text-slate-400">Pick a text channel to start sending messages.</div>
            </div>
          </div>
          <div className="ml-auto flex gap-2">
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 md:hidden" onClick={() => setChannelPanelOpen(true)}>Channels</button>
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 xl:hidden" onClick={() => setMemberPanelOpen(true)}>Members</button>
          </div>
        </header>
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-slate-500">
          <span className="md:hidden">Choose a channel from the menu above.</span>
          <span className="hidden md:inline">Choose a channel from the sidebar.</span>
        </div>
      </div>
    );
  }

  if (!isDM && activeChannel?.type === "voice") {
    return <VoiceChannel
      channel={activeChannel}
      canConnect={activeChannel.permissions?.connectVoice}
      onOpenChannels={() => setChannelPanelOpen(true)}
      onOpenMembers={() => setMemberPanelOpen(true)}
    />;
  }

  const title = isDM ? "Direct Message" : activeChannel?.name || "Channel";

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#202329]">
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-800/80 bg-[#191c23] px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-semibold ${isDM ? "bg-slate-700 text-slate-200" : "bg-amber-400/10 text-amber-300"}`}>
            {isDM ? "@" : activeChannel?.type === "voice" ? "◖" : "#"}
          </div>
          <div className="min-w-0">
            {!isDM && <div className="mb-0.5 truncate text-[9px] font-bold uppercase tracking-[.17em] text-slate-500">{server?.name || "Server"}</div>}
            <div className="truncate text-[15px] font-bold text-slate-100">{title}</div>
            <div className="truncate text-xs text-slate-400">
              {isDM ? "Direct message" : activeChannel?.topic || (activeChannel?.type === "voice" ? "Voice channel" : "Text channel")}
            </div>
          </div>
        </div>
        {!isDM && (
          <div className="ml-auto flex items-center gap-2">
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 md:hidden" onClick={() => setChannelPanelOpen(true)}>
              Channels
            </button>
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 xl:hidden" onClick={() => setMemberPanelOpen(true)}>
              Members
            </button>
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-7" id="chat-scroll">
        <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col gap-4">
          {!messages.length && !sendError && (
            <div className="mt-auto rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/30 p-6">
              <p className="text-xs font-bold uppercase tracking-[.16em] text-amber-300/80">
                {isDM ? "Conversation" : `Welcome to #${title}`}
              </p>
              <p className="mt-2 text-sm text-slate-400">This is the beginning of the conversation.</p>
            </div>
          )}
          {messages.map((msg) => (
            <Message
              key={msg.id}
              message={msg}
              me={user.id}
              canModerate={canModerate}
              onDelete={!isDM ? () => handleDeleteMessage(msg) : undefined}
            />
          ))}
          {typingUsers.length > 0 && (
            <div className="flex items-center gap-1 text-xs italic text-slate-400">
              {typingUsers.map((u) => u.username).join(", ")} {typingUsers.length === 1 ? "is typing" : "are typing"}…
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="shrink-0 border-t border-slate-800/80 bg-[#191c23] px-4 py-4 sm:px-6">
        {sendError && <p role="alert" className="mx-auto mb-2 max-w-3xl text-sm text-red-300">{sendError}</p>}
        {!isDM && !activeChannel?.permissions?.sendMessages ? (
          <p className="mx-auto max-w-3xl rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-3 text-sm text-slate-400">
            You can read this channel, but you do not have permission to send messages.
          </p>
        ) : (
          <form onSubmit={handleSend} className="mx-auto flex max-w-4xl gap-3">
            <div className="relative flex-1">
              <input
                className="input w-full py-2.5 pl-10 pr-4 text-sm"
                placeholder="Message this channel…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleTyping}
                disabled={sending}
              />
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-bee-500">🐝</div>
            </div>
            <button
              className="btn-primary px-4 disabled:opacity-50"
              disabled={!input.trim() || sending}
            >
              Send
            </button>
          </form>
        )}
      </div>
    </div>
  );

}
