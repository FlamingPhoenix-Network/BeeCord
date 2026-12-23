import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useEffect, useState } from "../router";
import { get } from "../api";

export default function MemberList() {
  const { servers, user, removeMember, updateMemberRole, getServerBans, unbanMember, setProfileUserId } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const [members, setMembers] = useState([]);
  const [error, setError] = useState("");
  const [busyUserId, setBusyUserId] = useState("");
  const [bans, setBans] = useState([]);
  const [showBans, setShowBans] = useState(false);

  const inDM = location.pathname.startsWith("/dm/");
  const serverId = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];
  const server = servers.find((item) => item.id === serverId);
  const canModerate = ["owner", "admin", "moderator"].includes(server?.currentRole);
  const canManageRoles = ["owner", "admin"].includes(server?.currentRole);

  useEffect(() => {
    if (!serverId) return;
    let active = true;
    get(`/servers/${serverId}/members`)
      .then((list) => {
        if (active) setMembers(list);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [serverId]);

  useEffect(() => {
    if (!socket || !serverId) return;
    const updatePresence = (users) => {
      const onlineIds = new Set(users.map((item) => item.id));
      setMembers((previous) => previous.map((member) => ({
        ...member,
        status: onlineIds.has(member.id) ? "online" : "offline",
      })));
    };
    const memberRemoved = ({ serverId: changedServerId, userId }) => {
      if (changedServerId === serverId) setMembers((previous) => previous.filter((item) => item.id !== userId));
    };
    const memberUpdated = ({ serverId: changedServerId, userId, role }) => {
      if (changedServerId === serverId) {
        setMembers((previous) => previous.map((item) => item.id === userId ? { ...item, role } : item));
      }
    };
    socket.on("users", updatePresence);
    socket.on("server_member_removed", memberRemoved);
    socket.on("server_member_updated", memberUpdated);
    if (socket.connected) socket.emit("get_presence", updatePresence);
    return () => {
      socket.off("users", updatePresence);
      socket.off("server_member_removed", memberRemoved);
      socket.off("server_member_updated", memberUpdated);
    };
  }, [socket, serverId]);

  if (inDM || !server) return null;

  async function moderate(memberId, ban) {
    setBusyUserId(memberId);
    setError("");
    try {
      await removeMember(serverId, memberId, ban);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyUserId("");
    }
  }

  async function changeRole(memberId, role) {
    setBusyUserId(memberId);
    setError("");
    try {
      await updateMemberRole(serverId, memberId, role);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyUserId("");
    }
  }

  async function toggleBans() {
    setError("");
    if (showBans) {
      setShowBans(false);
      return;
    }
    try {
      setBans(await getServerBans(serverId));
      setShowBans(true);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function handleUnban(userId) {
    setError("");
    try {
      await unbanMember(serverId, userId);
      setBans((previous) => previous.filter((item) => item.id !== userId));
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <aside className="hidden w-72 flex-shrink-0 flex-col border-l border-slate-800/80 bg-discord-sidebar xl:flex">
      <div className="px-4 py-3 border-b border-slate-800">
        <div className="font-semibold text-sm">{server.name}</div>
        <div className="text-xs text-slate-400">{members.length} members</div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2">
        <div className="mb-2 text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Members</div>
        {error && <p role="alert" className="mb-2 text-xs text-red-300">{error}</p>}
        <div className="space-y-1">
          {members.map((member) => (
            <div key={member.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-800/50">
              <span className={`h-2 w-2 shrink-0 rounded-full ${member.status === "online" ? "bg-bee-500" : "bg-slate-600"}`} />
              <button
                className="min-w-0 flex-1 truncate text-left text-sm text-slate-200 hover:text-amber-200"
                onClick={() => setProfileUserId(member.id)}
              >
                {member.displayName || member.username}
              </button>
              {member.systemRole === "admin" && (
                <span className="rounded-full bg-amber-400/10 px-1.5 py-0.5 text-[9px] font-medium text-amber-200" title="System Administrator">
                  Admin
                </span>
              )}
              <span className="text-[10px] text-slate-500">{member.role}</span>
              {canManageRoles && member.role !== "owner" && member.id !== user.id && (
                <select
                  aria-label={`Role for ${member.username}`}
                  className="max-w-20 bg-slate-800 text-[10px] text-slate-300"
                  value={member.role}
                  disabled={busyUserId === member.id}
                  onChange={(event) => changeRole(member.id, event.target.value)}
                >
                  {["member", "moderator", "admin"].map((role) => <option key={role} value={role}>{role}</option>)}
                </select>
              )}
              {canModerate && member.role !== "owner" && member.id !== user.id && (
                <div className="flex gap-1">
                  <button
                    className="text-[10px] text-amber-300 hover:text-amber-200"
                    disabled={busyUserId === member.id}
                    onClick={() => moderate(member.id, false)}
                  >Kick</button>
                  <button
                    className="text-[10px] text-red-300 hover:text-red-200"
                    disabled={busyUserId === member.id}
                    onClick={() => moderate(member.id, true)}
                  >Ban</button>
                </div>
              )}
            </div>
          ))}
          {!members.length && <p className="px-2 py-1 text-xs text-slate-500">No members found.</p>}
        </div>
        {canModerate && (
          <section className="mt-4 border-t border-slate-800 pt-3">
            <button onClick={toggleBans} className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-white">
              {showBans ? "Hide banned members" : "Manage bans"}
            </button>
            {showBans && (
              <div className="mt-2 space-y-1">
                {bans.map((banned) => (
                  <div key={banned.id} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-slate-300">{banned.username}</span>
                    <button onClick={() => handleUnban(banned.id)} className="text-xs text-bee-300 hover:text-white">Unban</button>
                  </div>
                ))}
                {!bans.length && <p className="text-xs text-slate-500">No banned members.</p>}
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
