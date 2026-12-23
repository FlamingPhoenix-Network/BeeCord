import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useParams } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { get, post } from "../api";
import Message from "./Message";

export default function ChatArea() {
  const {
    user,
    channels,
    dms,
    selectedChannelId,
    selectedDMId,
    setSelectedChannelId,
    handleCreateDM,
  } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const { serverId } = useParams();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState([]);
  const messagesEndRef = useRef(null);

  const isDM = location.pathname.startsWith("/dm/");
  const activeChannel = channels.find((c) => c.id === selectedChannelId);
  const activeDM = dms.find((d) => d.id === selectedDMId);

  useEffect(() => {
    if (isDM) {
      if (!selectedDMId) return;
      (async () => {
        try {
          const list = await get(`/api/dms/${selectedDMId}/messages`);
          setMessages(list);
        } catch (e) {
          console.error(e);
        }
      })();
    } else {
      if (!selectedChannelId) {
        setMessages([]);
        return;
      }
      (async () => {
        try {
          const list = await get(`/api/channels/${selectedChannelId}/messages`);
          setMessages(list);
        } catch (e) {
          console.error(e);
        }
      })();
    }
  }, [isDM, selectedChannelId, selectedDMId, get]);

  // socket listeners
  useEffect(() => {
    if (!socket) return;
    socket.on("new_message", (msg) => {
      if (!isDM && msg.channelId === selectedChannelId) {
        setMessages((prev) => [...prev, msg]);
      }
    });
    socket.on("new_dm_message", ({ dmId, message }) => {
      if (isDM && dmId === selectedDMId) {
        setMessages((prev) => [...prev, message]);
      }
    });
    socket.on("typing", ({ channelId, userId, username }) => {
      if (!isDM && channelId === selectedChannelId && userId !== user?.id) {
        setTypingUsers((prev) => {
          const next = prev.filter((u) => u.userId !== userId);
          next.push({ userId, username });
          return next;
        });
        setTimeout(() => {
          setTypingUsers((prev) => prev.filter((u) => u.userId !== userId));
        }, 2000);
      }
    });
    return () => {
      socket.off("new_message");
      socket.off("new_dm_message");
      socket.off("typing");
    };
  }, [socket, isDM, selectedChannelId, selectedDMId, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim()) return;
    setSending(true);
    try {
      if (isDM) {
        if (!selectedDMId) return;
        const me = user?.id || "demo";
        const other = activeDM?.userIds.find((id) => id !== me);
        if (!other) {
          await handleCreateDM(other);
          return;
        }
        socket.emit("send_dm", {
          dmId: selectedDMId,
          userId: me,
          username: user?.username || "beekeeper",
          content: input,
        });
      } else {
        socket.emit("send_message", {
          channelId: selectedChannelId,
          userId: user?.id || "demo",
          username: user?.username || "beekeeper",
          content: input,
        });
      }
    } finally {
      setInput("");
      setSending(false);
    }
  }

  function handleTyping() {
    if (!isDM && selectedChannelId && socket) {
      socket.emit("typing", {
        channelId: selectedChannelId,
        userId: user?.id || "demo",
        username: user?.username || "beekeeper",
      });
    }
  }

  if (loadingState()) return null;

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
        <header className="px-4 py-3 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-white font-semibold">#</div>
            <div>
              <div className="font-semibold">Select a channel</div>
              <div className="text-xs text-slate-400">Pick a text channel to start sending messages.</div>
            </div>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center p-8 text-slate-500 text-sm">
          Choose a channel from the sidebar.
        </div>
      </div>
    );
  }

  const me = user?.id || "demo";
  const title = isDM ? "Direct Message" : activeChannel?.name || "Channel";

  return (
    <div className="flex flex-col h-full min-w-0 bg-discord-bg">
      <header className="px-4 py-3 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold ${isDM ? "bg-slate-700" : "bg-bee-600"}`}>
            {isDM ? "DM" : "#"}
          </div>
          <div>
            <div className="font-semibold truncate max-w-[200px]">{title}</div>
            <div className="text-xs text-slate-400 truncate max-w-[200px]">
              {isDM ? "Direct message" : activeChannel?.topic || "Text channel"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors" title="Call">
            📞
          </button>
          <button className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors" title="Pin">
            📌
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3" id="chat-scroll">
        {messages.map((msg) => (
          <Message key={msg.id} message={msg} me={user?.id || "demo"} />
        ))}
        {typingUsers.length > 0 && (
          <div className="flex items-center gap-1 text-xs text-slate-400 italic">
            {typingUsers.map((u) => u.username).join(", ")} {typingUsers.length === 1 ? "is typing" : "are typing"}…
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t border-slate-800 bg-slate-900/80 backdrop-blur p-3">
        <form onSubmit={handleSend} className="max-w-3xl mx-auto flex gap-3">
          <div className="relative flex-1">
            <input
              className="input w-full pl-10 pr-4 py-2.5 text-sm"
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

  function loadingState() {
    return false;
  }
}
