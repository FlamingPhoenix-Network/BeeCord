import { useApp } from "./context/AppContext";
import { useSocket } from "./context/SocketContext";
import ServerList from "./components/ServerList";
import ChannelList from "./components/ChannelList";
import ChatArea from "./components/ChatArea";
import MemberList from "./components/MemberList";
import DMList from "./components/DMList";
import CreateServerModal from "./components/CreateServerModal";
import { useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";

export default function App() {
  const { user, servers, loading, createServerOpen, setCreateServerOpen, setNavigateFn } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setNavigateFn(navigate);
  }, [navigate, setNavigateFn]);

  // join socket + announce user when connected
  useEffect(() => {
    if (!socket) return;
    socket.on("connect", () => {
      socket.emit("join", { userId: user?.id, username: user?.username });
    });
    return () => socket.off("connect");
  }, [socket, user]);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-discord-bg">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-bee-500 flex items-center justify-center text-white font-bold text-xl">B</div>
          <div className="text-bee-400 font-semibold tracking-widest uppercase text-sm">BeeHex</div>
          <div className="h-3 w-24 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full w-full bg-bee-500 animate-pulse"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden">
      <ServerList servers={servers} onCreate={() => setCreateServerOpen(true)} />
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {location.pathname.startsWith("/dm/") ? (
          <DMList />
        ) : (
          <>
            <ChannelList />
            <ChatArea />
            <MemberList />
          </>
        )}
      </div>
      <CreateServerModal
        open={createServerOpen}
        onClose={() => setCreateServerOpen(false)}
      />
    </div>
  );
}
