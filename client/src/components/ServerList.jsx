import { useApp } from "../context/AppContext";
import { useNavigate, useState } from "../router";

export default function ServerList({ servers: propServers, onCreate }) {
  const { servers, user, selectServer, joinInvite, logout, updateProfile } = useApp();
  const navigate = useNavigate();
  const [inviteCode, setInviteCode] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [joining, setJoining] = useState(false);
  const [profileName, setProfileName] = useState(user.username);
  const [profileError, setProfileError] = useState("");

  const displayServers = propServers || servers;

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

  async function handleProfileSave(event) {
    event.preventDefault();
    setProfileError("");
    try {
      await updateProfile({ username: profileName });
    } catch (error) {
      setProfileError(error.message);
    }
  }

  return (
    <aside className="w-16 lg:w-60 flex-shrink-0 border-r border-slate-800 bg-discord-sidebar flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
          className="flex items-center gap-2 group"
        >
          <div className="w-8 h-8 rounded-full bg-bee-500 flex items-center justify-center text-white font-bold text-lg group-hover:scale-110 transition-transform">B</div>
          <span className="text-xl font-bold font-bee hidden lg:block text-bee-400 group-hover:text-bee-300">BeeCord</span>
        </a>
        <button
          className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          onClick={() => onCreate()}
          title="Add a server"
        >
          +
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
        {displayServers.map((server) => (
          <button
            key={server.id}
            onClick={() => selectServer(server.id)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors hover:bg-slate-800/50"
          >
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-semibold">
              {server.name.charAt(0).toUpperCase()}
            </div>
            <span className="truncate">{server.name}</span>
          </button>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-slate-800">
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

      <div className="border-t border-slate-800 p-3">
        <form onSubmit={handleProfileSave} className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bee-600 text-xs font-bold">
            {user.username.charAt(0).toUpperCase()}
          </div>
          <input
            aria-label="Username"
            className="input min-w-0 flex-1 px-2 py-1 text-xs"
            value={profileName}
            onChange={(event) => setProfileName(event.target.value)}
            maxLength={24}
          />
          <button className="btn-ghost px-2 py-1 text-xs" title="Save profile">Save</button>
        </form>
        {profileError && <p role="alert" className="mt-1 text-xs text-red-300">{profileError}</p>}
        <button onClick={() => logout().catch((error) => setProfileError(error.message))} className="mt-2 w-full text-left text-xs text-slate-400 hover:text-white">
          Sign out
        </button>
      </div>
    </aside>
  );
}
