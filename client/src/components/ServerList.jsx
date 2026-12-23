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
    <aside className="flex w-16 flex-shrink-0 flex-col border-r border-slate-800/80 bg-discord-sidebar lg:w-60">
      <div className="flex flex-col items-center gap-3 border-b border-slate-800/80 px-2 py-3 lg:flex-row lg:justify-between lg:px-4">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="flex items-center gap-2 group"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-bee-600 text-lg font-black text-slate-950 shadow-lg shadow-amber-950/20 transition-transform group-hover:scale-105">B</div>
          <span className="hidden text-lg font-bold tracking-tight text-amber-300 group-hover:text-amber-200 lg:block">BeeCord</span>
        </a>
        <button
          className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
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
            className={`group relative flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 lg:px-3 ${
              selectedServerId === server.id
                ? "bg-amber-400/10 text-amber-100"
                : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            {selectedServerId === server.id && <span className="absolute -left-2 h-7 w-1 rounded-r-full bg-amber-400" />}
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
              selectedServerId === server.id ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-300 group-hover:bg-slate-700"
            }`}>
              {server.name.charAt(0).toUpperCase()}
            </div>
            <span className="hidden truncate lg:block">{server.name}</span>
          </button>
        ))}
        {displayServers.length === 0 && (
          <div className="hidden rounded-xl border border-dashed border-slate-700 px-3 py-4 text-center lg:block">
            <p className="text-xs leading-relaxed text-slate-400">Your servers will show up here.</p>
            <button type="button" onClick={onCreate} className="mt-3 text-xs font-semibold text-amber-300 hover:text-amber-200">
              Create your first server
            </button>
          </div>
        )}
        {user.systemRole === "admin" && (
          <button
            type="button"
            aria-current={location.pathname === "/admin" ? "page" : undefined}
            title="System administration"
            onClick={() => navigate("/admin")}
            className={`group relative flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 lg:px-3 ${
              location.pathname === "/admin" ? "bg-amber-400/10 text-amber-100" : "text-slate-400 hover:bg-slate-800/80 hover:text-white"
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-xs font-bold text-amber-300 group-hover:bg-slate-700">A</span>
            <span className="hidden truncate lg:block">Admin</span>
          </button>
        )}
      </nav>

      <div className="hidden border-t border-slate-800/80 px-3 py-3 lg:block lg:px-4">
        <form onSubmit={handleJoinInvite} className="space-y-2">
          <label htmlFor="invite-code" className="text-[10px] text-slate-500 uppercase tracking-wider">Join a server</label>
          <input
            id="invite-code"
            className="input w-full min-w-0 text-xs"
            placeholder="Invite code"
            value={inviteCode}
            onChange={(event) => setInviteCode(event.target.value)}
            required
          />
          <button className="btn-ghost w-full text-xs" disabled={joining || !inviteCode.trim()}>
            {joining ? "Joining…" : "Join with invite"}
          </button>
          {inviteError && <p role="alert" className="text-xs text-red-300">{inviteError}</p>}
        </form>
      </div>

      <div className="hidden border-t border-slate-800/80 p-3 lg:block">
        <button
          type="button"
          onClick={() => setProfileUserId(user.id)}
          className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-slate-800"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500 text-sm font-bold text-slate-950">
            {user.displayName?.charAt(0).toUpperCase() || user.username.charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-100">{user.displayName || user.username}</span>
            <span className="block truncate text-xs text-slate-500">@{user.username}</span>
          </span>
          <span className="text-slate-500" aria-hidden="true">›</span>
        </button>
        {user.systemRole === "admin" && <p className="px-2 pt-1 text-[10px] font-medium text-amber-300">System Administrator</p>}
        <button onClick={() => logout().catch((error) => setAccountError(error.message))} className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-white">
          Sign out
        </button>
        {accountError && <p role="alert" className="mt-1 text-xs text-red-300">{accountError}</p>}
      </div>

      <details className="relative border-t border-slate-800/80 p-2 lg:hidden">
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
            <p className="mb-2 truncate text-xs text-slate-400">@{user.username}</p>
            <button onClick={() => setProfileUserId(user.id)} className="w-full rounded-lg px-3 py-2 text-left text-sm text-amber-200 transition-colors hover:bg-slate-800">
              View / edit profile
            </button>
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
