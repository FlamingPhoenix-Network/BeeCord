import { useApp } from "../context/AppContext";
import { useSocket } from "../context/SocketContext";
import { useLocation, useEffect, useState } from "../router";
import { get } from "../api";

export default function MemberList() {
  const {
    servers,
    user,
    removeMember,
    updateMemberRole,
    getServerBans,
    unbanMember,
    getServerRoles,
    setMemberCustomRole,
    setProfileUserId,
    memberPanelOpen,
    setMemberPanelOpen,
  } = useApp();
  const socket = useSocket();
  const location = useLocation();
  const [members, setMembers] = useState([]);
  const [error, setError] = useState("");
  const [busyUserId, setBusyUserId] = useState("");
  const [bans, setBans] = useState([]);
  const [showBans, setShowBans] = useState(false);
  const [profilePopover, setProfilePopover] = useState(null);
  const [customRoles, setCustomRoles] = useState([]);

  const inDM = location.pathname.startsWith("/dm/");
  const serverId = location.pathname.match(/^\/servers\/([^/]+)/)?.[1];
  const server = servers.find((item) => item.id === serverId);
  const canModerate = Boolean(server?.permissions?.manageMembers);
  const canManageRoles = Boolean(server?.permissions?.manageRoles);

  useEffect(() => {
    if (!serverId) return;
    let active = true;
    setError("");
    const loadMembers = async () => {
      try {
        const [list, roleData] = await Promise.all([
          get(`/servers/${serverId}/members`),
          getServerRoles(serverId),
        ]);
        if (!active) return;
        setMembers(list);
        setCustomRoles(roleData.roles.filter((role) => !role.baseRole));
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    };
    loadMembers();
    const refreshRoles = ({ serverId: changedServerId }) => {
      if (changedServerId !== serverId) return;
      loadMembers();
    };
    socket.on("server_member_roles_updated", refreshRoles);
    socket.on("server_permissions_updated", refreshRoles);
    return () => {
      active = false;
      socket.off("server_member_roles_updated", refreshRoles);
      socket.off("server_permissions_updated", refreshRoles);
    };
  }, [serverId, socket]);

  useEffect(() => {
    setMembers([]);
    setBans([]);
    setShowBans(false);
    setProfilePopover(null);
    setCustomRoles([]);
    if (!serverId) setMemberPanelOpen(false);
  }, [serverId, setMemberPanelOpen]);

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
    const target = members.find((member) => member.id === memberId);
    const action = ban ? "ban" : "kick";
    if (!window.confirm(`${action === "ban" ? "Ban" : "Kick"} ${target?.displayName || target?.username || "this member"}?`)) return;
    setBusyUserId(memberId);
    setError("");
    try {
      await removeMember(serverId, memberId, ban);
      setProfilePopover(null);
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
      setMembers((previous) => previous.map((member) => member.id === memberId ? { ...member, role } : member));
      setProfilePopover((previous) => previous?.member.id === memberId
        ? { ...previous, member: { ...previous.member, role } }
        : previous);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyUserId("");
    }
  }

  async function changeCustomRole(memberId, roleId, assigned) {
    setBusyUserId(memberId);
    setError("");
    try {
      await setMemberCustomRole(serverId, memberId, roleId, assigned);
      const role = customRoles.find((item) => item.id === roleId);
      const updateMemberRoles = (member) => {
        if (member.id !== memberId) return member;
        const currentRoles = member.customRoles || [];
        return {
          ...member,
          customRoles: assigned
            ? [...currentRoles.filter((item) => item.id !== roleId), role]
            : currentRoles.filter((item) => item.id !== roleId),
        };
      };
      setMembers((previous) => previous.map(updateMemberRoles));
      setProfilePopover((previous) => previous?.member.id === memberId
        ? { ...previous, member: updateMemberRoles(previous.member) }
        : previous);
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

  function openMemberPopover(member, event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const width = Math.min(288, window.innerWidth - 24);
    const height = 320;
    const left = rect.left > window.innerWidth / 2
      ? Math.max(12, rect.left - width - 8)
      : Math.min(window.innerWidth - width - 12, rect.right + 8);
    const top = Math.max(12, Math.min(rect.top, window.innerHeight - height - 12));
    setProfilePopover({ member, position: { left, top } });
    setMemberPanelOpen(false);
  }

  return (
    <>
      {memberPanelOpen && (
        <button
          type="button"
          aria-label="Close member list"
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-[2px] xl:hidden"
          onClick={() => setMemberPanelOpen(false)}
        />
      )}
      <aside className={`${
        memberPanelOpen
          ? "fixed inset-y-0 right-0 z-40 flex w-72 flex-shrink-0 flex-col border-l border-slate-800/80 bg-[#171a21] shadow-2xl xl:static xl:z-auto xl:w-60 xl:shadow-none"
          : "hidden w-60 flex-shrink-0 flex-col border-l border-slate-800/80 bg-[#171a21] xl:flex"
      }`}>
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[.16em] text-slate-500">Members</div>
          <div className="mt-1 text-xs text-slate-300">{members.length} in {server.name}</div>
        </div>
        <button type="button" className="rounded-lg px-2 py-1 text-slate-400 hover:bg-slate-800 hover:text-white xl:hidden" onClick={() => setMemberPanelOpen(false)}>×</button>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {error && <p role="alert" className="mb-2 text-xs text-red-300">{error}</p>}
        <div className="space-y-1">
          {members.map((member) => (
            <div key={member.id} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-slate-800/60">
              <button
                className="flex min-w-0 flex-1 items-center gap-2.5 truncate text-left text-[13px] text-slate-300 hover:text-white"
                onClick={(event) => openMemberPopover(member, event)}
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-700 text-xs font-semibold text-slate-200 ring-1 ring-slate-600/70">
                  {member.avatarUrl && <img src={member.avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                  {member.displayName?.charAt(0).toUpperCase() || member.username.charAt(0).toUpperCase()}
                  <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-discord-sidebar ${member.status === "online" ? "bg-emerald-400" : "bg-slate-500"}`} />
                </span>
                <span className="min-w-0 flex-1 truncate">{member.displayName || member.username}</span>
                {member.systemRole === "admin" && <span className="text-[9px] font-semibold text-amber-300" title="System Administrator">SYS</span>}
              </button>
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
      {profilePopover && (
        <>
          <button
            type="button"
            aria-label="Close member profile"
            className="fixed inset-0 z-50 cursor-default"
            onClick={() => setProfilePopover(null)}
          />
          <section
            aria-label={`${profilePopover.member.displayName || profilePopover.member.username} server profile`}
            className="fixed z-[51] max-h-[calc(100dvh-1.5rem)] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
            style={profilePopover.position}
          >
            <div className="h-16 bg-gradient-to-r from-amber-500/50 via-amber-900/30 to-slate-800" />
            <div className="px-4 pb-4">
              <div className="-mt-8 flex items-end justify-between">
                <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-4 border-slate-900 bg-amber-500 text-xl font-bold text-slate-950">
                  {profilePopover.member.avatarUrl && (
                    <img src={profilePopover.member.avatarUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  )}
                  {profilePopover.member.displayName?.charAt(0).toUpperCase() || profilePopover.member.username.charAt(0).toUpperCase()}
                </span>
                <span className={`mb-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                  profilePopover.member.status === "online"
                    ? "bg-emerald-400/10 text-emerald-200"
                    : "bg-slate-800 text-slate-400"
                }`}>
                  {profilePopover.member.status === "online" ? "Online" : "Offline"}
                </span>
              </div>
              <h2 className="mt-3 truncate text-base font-bold text-white">{profilePopover.member.displayName || profilePopover.member.username}</h2>
              <p className="truncate text-xs text-slate-400">@{profilePopover.member.username}</p>
              <div className="mt-3 rounded-xl bg-slate-800/70 p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Server profile</p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Role</span>
                  <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-amber-100">{profilePopover.member.role}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Member since</span>
                  <span className="text-slate-200">
                    {profilePopover.member.joinedAt
                      ? new Date(profilePopover.member.joinedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
                      : "Unknown"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn-primary mt-3 w-full"
                onClick={() => {
                  setProfileUserId(profilePopover.member.id);
                  setProfilePopover(null);
                }}
              >View full profile</button>
              {canManageRoles && profilePopover.member.role !== "owner" && profilePopover.member.id !== user.id && (
                <label className="mt-3 block text-xs font-medium text-slate-400">
                  Server role
                  <select
                    className="input mt-1 text-sm"
                    value={profilePopover.member.role}
                    disabled={busyUserId === profilePopover.member.id}
                    onChange={(event) => changeRole(profilePopover.member.id, event.target.value)}
                  >
                    {["member", "moderator", ...(server.currentRole === "owner" ? ["admin"] : [])]
                      .map((role) => <option key={role} value={role}>{role}</option>)}
                  </select>
                </label>
              )}
              {canManageRoles && profilePopover.member.id !== user.id && customRoles.length > 0 && (
                <fieldset className="mt-3">
                  <legend className="text-xs font-medium text-slate-400">Custom roles</legend>
                  <div className="mt-1 space-y-1 rounded-xl bg-slate-800/70 p-2">
                    {customRoles.map((role) => (
                      <label key={role.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-700/70">
                        <input
                          type="checkbox"
                          className="accent-amber-400"
                          checked={(profilePopover.member.customRoles || []).some((item) => item.id === role.id)}
                          disabled={busyUserId === profilePopover.member.id}
                          onChange={(event) => changeCustomRole(profilePopover.member.id, role.id, event.target.checked)}
                        />
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: role.color }} />
                        <span className="truncate">{role.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {canModerate && profilePopover.member.role !== "owner" && profilePopover.member.id !== user.id && (
                <div className="mt-3 flex gap-2">
                  <button type="button" className="btn-ghost flex-1 text-xs" disabled={busyUserId === profilePopover.member.id} onClick={() => moderate(profilePopover.member.id, false)}>Kick</button>
                  <button type="button" className="btn-danger flex-1 text-xs" disabled={busyUserId === profilePopover.member.id} onClick={() => moderate(profilePopover.member.id, true)}>Ban</button>
                </div>
              )}
              {error && <p role="alert" className="mt-3 rounded-lg bg-red-950/50 p-2 text-xs text-red-200">{error}</p>}
            </div>
          </section>
        </>
      )}
    </>
  );
}
