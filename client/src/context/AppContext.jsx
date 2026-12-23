import { createContext, useContext, useEffect, useState } from "react";
import { ApiError, del, get, patch, post } from "../api";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [servers, setServers] = useState([]);
  const [channels, setChannels] = useState([]);
  const [dms, setDms] = useState([]);
  const [selectedChannelId, setSelectedChannelId] = useState(null);
  const [selectedDMId, setSelectedDMId] = useState(null);
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [dataError, setDataError] = useState("");
  const [navigateFn, setNavigateFn] = useState(null);
  const [profileUserId, setProfileUserId] = useState(null);

  useEffect(() => {
    let active = true;
    get("/auth/me")
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          setUser(null);
        } else {
          setAuthError(error.message);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setServers([]);
      setChannels([]);
      setDms([]);
      setSelectedChannelId(null);
      setSelectedDMId(null);
      setDataLoading(false);
      return;
    }

    let active = true;
    setDataLoading(true);
    setDataError("");
    Promise.all([get("/servers"), get("/dms")])
      .then(([serverList, dmList]) => {
        if (!active) return;
        setServers(serverList);
        setDms(dmList);
      })
      .catch((error) => {
        if (active) setDataError(error.message);
      })
      .finally(() => {
        if (active) setDataLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  function go(path) {
    navigateFn?.(path);
  }

  async function login(credentials) {
    const result = await post("/auth/login", credentials);
    setAuthError("");
    setUser(result.user);
  }

  async function register(details) {
    const result = await post("/auth/register", details);
    setAuthError("");
    setUser(result.user);
  }

  async function logout() {
    await post("/auth/logout");
    setUser(null);
  }

  async function updateProfile(profile) {
    const result = await patch("/auth/profile", profile);
    setUser(result.user);
    return result.user;
  }

  async function getProfile(userId) {
    const result = await get(`/users/${userId}/profile`);
    return result.user;
  }

  async function getAdminUsers() {
    return get("/admin/users");
  }

  async function getAdminBadges() {
    return get("/admin/badges");
  }

  async function awardBadge(userId, badgeKey) {
    return post(`/admin/users/${userId}/badges`, { badgeKey });
  }

  async function revokeBadge(userId, badgeKey) {
    return del(`/admin/users/${userId}/badges/${encodeURIComponent(badgeKey)}`);
  }

  async function setUserSuspension(userId, suspended) {
    if (suspended) return post(`/admin/users/${userId}/ban`, {});
    return del(`/admin/users/${userId}/ban`);
  }

  async function refreshData() {
    const [serverList, dmList] = await Promise.all([get("/servers"), get("/dms")]);
    setServers(serverList);
    setDms(dmList);
  }

  async function handleCreateServer({ name, description }) {
    const server = await post("/servers", { name, description });
    setServers((previous) => [...previous, server]);
    setCreateServerOpen(false);
    go(`/servers/${server.id}`);
    return server;
  }

  async function handleCreateChannel(serverId, { name, topic }) {
    const channel = await post(`/servers/${serverId}/channels`, { name, topic });
    setChannels((previous) => [...previous, channel]);
    setSelectedChannelId(channel.id);
    go(`/servers/${serverId}`);
    return channel;
  }

  async function handleCreateDM(otherUserId) {
    const dm = await post("/dms", { otherUserId });
    setDms((previous) => previous.some((item) => item.id === dm.id) ? previous : [...previous, dm]);
    setSelectedDMId(dm.id);
    go(`/dm/${dm.id}`);
    return dm;
  }

  async function createInvite(serverId) {
    return post(`/servers/${serverId}/invites`, {});
  }

  async function joinInvite(code) {
    const result = await post(`/invites/${encodeURIComponent(code)}/join`, {});
    await refreshData();
    setSelectedChannelId(null);
    setSelectedDMId(null);
    go(`/servers/${result.serverId}`);
    return result;
  }

  async function removeMember(serverId, userId, ban = false) {
    if (ban) {
      await post(`/servers/${serverId}/bans/${userId}`, {});
    } else {
      await del(`/servers/${serverId}/members/${userId}`);
    }
  }

  async function updateMemberRole(serverId, userId, role) {
    return patch(`/servers/${serverId}/members/${userId}/role`, { role });
  }

  async function getServerBans(serverId) {
    return get(`/servers/${serverId}/bans`);
  }

  async function unbanMember(serverId, userId) {
    return del(`/servers/${serverId}/bans/${userId}`);
  }

  const value = {
    user,
    servers,
    channels,
    dms,
    selectedChannelId,
    setSelectedChannelId,
    selectedDMId,
    setSelectedDMId,
    loading: authLoading || Boolean(user && dataLoading),
    authError,
    dataError,
    profileUserId,
    setProfileUserId,
    createServerOpen,
    setCreateServerOpen,
    setNavigateFn,
    setChannels,
    setDms,
    login,
    register,
    logout,
    updateProfile,
    getProfile,
    getAdminUsers,
    getAdminBadges,
    awardBadge,
    revokeBadge,
    setUserSuspension,
    refreshData,
    handleCreateServer,
    handleCreateChannel,
    handleCreateDM,
    createInvite,
    joinInvite,
    removeMember,
    updateMemberRole,
    getServerBans,
    unbanMember,
    selectServer: (id) => {
      setSelectedChannelId(null);
      setSelectedDMId(null);
      go(`/servers/${id}`);
    },
    selectDM: (id) => {
      setSelectedChannelId(null);
      setSelectedDMId(id);
      go(`/dm/${id}`);
    },
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider");
  return context;
}
