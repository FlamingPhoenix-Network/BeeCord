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
  const canModerate = ["owner", "admin", "moderator"].includes(server?.currentRole);
  const activeChannel = channels.find((c) => c.id === selectedChannelId);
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
      <div className="flex flex-col h-full">
        <header className="px-4 py-3 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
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
      <div className="flex flex-col h-full">
        <header className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/70 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/10 font-semibold text-amber-300">#</div>
            <div>
              <div className="font-semibold">Select a channel</div>
              <div className="text-xs text-slate-400">Pick a text channel to start sending messages.</div>
            </div>
          </div>
          <div className="ml-auto flex gap-2 md:hidden">
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800" onClick={() => setChannelPanelOpen(true)}>Channels</button>
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800" onClick={() => setMemberPanelOpen(true)}>Members</button>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-8 text-slate-500 text-sm">
          <span className="md:hidden">Choose a channel from the menu above.</span>
          <span className="hidden md:inline">Choose a channel from the sidebar.</span>
        </div>
      </div>
    );
  }

  if (!isDM && activeChannel?.type === "voice") {
    return <VoiceChannel channel={activeChannel} onOpenChannels={() => setChannelPanelOpen(true)} onOpenMembers={() => setMemberPanelOpen(true)} />;
  }

  const title = isDM ? "Direct Message" : activeChannel?.name || "Channel";

  return (
    <div className="flex h-full min-w-0 flex-col bg-discord-bg">
      <header className="flex items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/70 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-semibold ${isDM ? "bg-slate-700 text-slate-200" : "bg-amber-400/10 text-amber-300"}`}>
            {isDM ? "DM" : "#"}
          </div>
          <div>
            <div className="font-semibold truncate max-w-[200px]">{title}</div>
            <div className="text-xs text-slate-400 truncate max-w-[200px]">
              {isDM ? "Direct message" : activeChannel?.topic || "Text channel"}
            </div>
          </div>
        </div>
        {!isDM && (
          <div className="ml-auto flex items-center gap-2 md:hidden">
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800" onClick={() => setChannelPanelOpen(true)}>
              Channels
            </button>
            <button type="button" className="rounded-lg px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800" onClick={() => setMemberPanelOpen(true)}>
              Members
            </button>
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3" id="chat-scroll">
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
          <div className="flex items-center gap-1 text-xs text-slate-400 italic">
            {typingUsers.map((u) => u.username).join(", ")} {typingUsers.length === 1 ? "is typing" : "are typing"}…
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-slate-800/80 bg-slate-900/80 p-3 backdrop-blur">
        {sendError && <p role="alert" className="mx-auto mb-2 max-w-3xl text-sm text-red-300">{sendError}</p>}
        <form onSubmit={handleSend} className="max-w-3xl mx-auto flex gap-3">
          <div className="relative flex-1">
            <input
              className="input w-full py-2.5 pl-10 pr-4 text-sm"
              placeholder="Message The Hive…"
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
      </div>
    </div>
  );

}
