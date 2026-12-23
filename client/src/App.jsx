import { useApp } from "./context/AppContext";
import ServerList from "./components/ServerList";
import ChannelList from "./components/ChannelList";
import ChatArea from "./components/ChatArea";
import MemberList from "./components/MemberList";
import DMList from "./components/DMList";
import CreateServerModal from "./components/CreateServerModal";
import { useLocation, useNavigate, useEffect, useState } from "./router";
import AuthPage from "./components/AuthPage";
import AdminPanel from "./components/AdminPanel";
import ProfileModal from "./components/ProfileModal";

export default function App() {
  const { user, servers, loading, dataError, createServerOpen, setCreateServerOpen, setNavigateFn, joinInvite } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setNavigateFn(() => navigate);
  }, [navigate, setNavigateFn]);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-discord-bg">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-bee-500 flex items-center justify-center text-white font-bold text-xl">B</div>
          <div className="text-bee-400 font-semibold tracking-widest uppercase text-sm">BeeCord</div>
          <div className="h-3 w-24 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full w-full bg-bee-500 animate-pulse"></div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  const inviteCode = location.pathname.match(/^\/invite\/([^/]+)/)?.[1];
  if (inviteCode) return <InviteLanding code={inviteCode} onJoin={joinInvite} />;

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-discord-bg">
      <ServerList servers={servers} onCreate={() => setCreateServerOpen(true)} />
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {dataError && <div role="alert" className="border-b border-red-400/20 bg-red-950/70 px-4 py-2 text-sm text-red-200">{dataError}</div>}
        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          {location.pathname === "/admin" ? (
            <AdminPanel />
          ) : location.pathname.startsWith("/dm/") ? (
            <DMList />
          ) : (
            <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              <ChannelList />
              <ChatArea />
              <MemberList />
            </div>
          )}
        </div>
      </div>
      <CreateServerModal
        open={createServerOpen}
        onClose={() => setCreateServerOpen(false)}
      />
      <ProfileModal />
    </div>
  );
}

function InviteLanding({ code, onJoin }) {
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  async function handleJoin() {
    setJoining(true);
    setError("");
    try {
      await onJoin(code);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-discord-bg px-4">
      <section className="w-full max-w-md rounded-2xl border border-slate-700 bg-discord-sidebar p-7 text-center">
        <h1 className="text-xl font-bold text-white">You’ve been invited</h1>
        <p className="mt-2 text-sm text-slate-400">Join this BeeCord server using your account.</p>
        {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
        <button className="btn-primary mt-5 w-full py-2.5" onClick={handleJoin} disabled={joining}>
          {joining ? "Joining…" : "Join server"}
        </button>
      </section>
    </main>
  );
}
