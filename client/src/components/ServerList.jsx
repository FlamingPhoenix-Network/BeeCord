import { useApp } from "../context/AppContext";
import { useLocation, useNavigate, useState } from "../router";

export default function ServerList({ servers: propServers, onCreate }) {
  const { servers, user, selectServer, joinInvite, logout, setProfileUserId } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [inviteCode, setInviteCode] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [joining, setJoining] = useState(false);
  const [accountError, setAccountError] = useState("");

  const displayServers = propServers || servers;
  const selectedServerId = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];

  async function handleJoinInvite(event) {
    event.preventDefault();
    setInviteError("");
    setJoining(true);
    try {
      await joinInvite(inviteCode.trim());
      setInviteCode("");
    } catch (error) {
      setInviteError(error.message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <aside className="relative z-20 flex w-[4.5rem] flex-shrink-0 flex-col border-r border-slate-800/80 bg-[#111318]">
      <div className="flex flex-col items-center gap-3 border-b border-slate-800/70 px-2 py-4">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="flex items-center gap-2 group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-bee-600 text-lg font-black text-slate-950 shadow-lg shadow-amber-950/20 transition-all group-hover:rounded-xl">B</div>
        </a>
        <button
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-dashed border-slate-700 text-xl text-emerald-300 transition-all hover:rounded-xl hover:border-emerald-300 hover:bg-emerald-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          onClick={() => onCreate()}
          title="Add a server"
          aria-label="Add a server"
        >
          +
        </button>
      </div>

      <nav aria-label="Your servers" className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
        {displayServers.map((server) => (
          <button
            key={server.id}
            onClick={() => selectServer(server.id)}
            aria-current={selectedServerId === server.id ? "page" : undefined}
            title={server.name}
            className={`group relative flex w-full items-center justify-center rounded-xl py-1.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              selectedServerId === server.id
                ? "text-amber-100"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {selectedServerId === server.id && <span className="absolute -left-2 h-8 w-1 rounded-r-full bg-amber-300" />}
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold transition-all ${
              selectedServerId === server.id
                ? "rounded-xl bg-amber-300 text-slate-950 shadow-lg shadow-amber-950/20"
                : "bg-[#252932] text-slate-300 group-hover:rounded-xl group-hover:bg-amber-300 group-hover:text-slate-950"
            }`}>
              {server.name.charAt(0).toUpperCase()}
            </div>
          </button>
        ))}
        {displayServers.length === 0 && (
          <button type="button" onClick={onCreate} title="Create your first server" aria-label="Create your first server" className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-dashed border-slate-700 text-xl text-slate-400 transition-colors hover:border-amber-400 hover:bg-amber-400/10 hover:text-amber-200">+</button>
        )}
        {user.systemRole === "admin" && (
          <button
            type="button"
            aria-current={location.pathname === "/admin" ? "page" : undefined}
            title="System administration"
            onClick={() => navigate("/admin")}
            className={`group relative flex w-full items-center justify-center rounded-xl py-1.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              location.pathname === "/admin" ? "bg-amber-400/10 text-amber-100" : "text-slate-400 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#252932] text-xs font-bold text-amber-300 transition-all group-hover:rounded-xl group-hover:bg-slate-700">A</span>
          </button>
        )}
      </nav>

      <details className="relative border-t border-slate-800/70 p-2">
        <summary aria-label="Account and invite options" className="flex h-10 cursor-pointer list-none items-center justify-center rounded-xl transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-slate-950">
            {user.username.charAt(0).toUpperCase()}
          </span>
        </summary>
        <div className="absolute bottom-2 left-full z-50 ml-2 w-72 max-w-[calc(100vw-5rem)] rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl">
          <form onSubmit={handleJoinInvite} className="space-y-2">
            <label htmlFor="mobile-invite-code" className="text-xs font-semibold uppercase tracking-wider text-slate-400">Join a server</label>
            <input
              id="mobile-invite-code"
              className="input w-full text-sm"
              placeholder="Invite code"
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
              required
            />
            <button className="btn-primary w-full text-sm" disabled={joining || !inviteCode.trim()}>
              {joining ? "Joining…" : "Join with invite"}
            </button>
            {inviteError && <p role="alert" className="text-xs text-red-300">{inviteError}</p>}
          </form>
          <div className="mt-4 border-t border-slate-800 pt-4">
            <p className="mb-2 w-full truncate text-xs font-semibold text-slate-200">
              {user.displayName || user.username} <span className="font-normal text-slate-500">@{user.username}</span>
            </p>
            <button onClick={() => setProfileUserId(user.id)} className="w-full rounded-lg px-3 py-2 text-left text-sm text-amber-200 transition-colors hover:bg-slate-800">
              View / edit full profile
            </button>
            {user.systemRole === "admin" && <p className="px-3 pt-2 text-[10px] font-medium text-amber-300">System Administrator</p>}
          </div>
          <button onClick={() => logout().catch((error) => setAccountError(error.message))} className="mt-3 w-full rounded-lg px-3 py-2 text-left text-sm text-slate-400 transition-colors hover:bg-slate-800 hover:text-white">
            Sign out
          </button>
          {accountError && <p role="alert" className="mt-1 text-xs text-red-300">{accountError}</p>}
        </div>
      </details>
    </aside>
  );
}
