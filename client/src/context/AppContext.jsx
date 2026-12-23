import { createContext, useContext, useEffect, useState } from "react";
import { ApiError, del, get, patch, post, put } from "../api";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [servers, setServers] = useState([]);
  const [channels, setChannels] = useState([]);
  const [categories, setCategories] = useState([]);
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
  const [channelPanelOpen, setChannelPanelOpen] = useState(false);
  const [memberPanelOpen, setMemberPanelOpen] = useState(false);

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
      setCategories([]);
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
    setChannelPanelOpen(false);
    setMemberPanelOpen(false);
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
    setChannelPanelOpen(false);
    setMemberPanelOpen(false);
    go(`/servers/${server.id}`);
    return server;
  }

  async function handleCreateChannel(serverId, { name, topic, type, categoryId }) {
    const channel = await post(`/servers/${serverId}/channels`, { name, topic, type, categoryId });
    setChannels((previous) => [...previous, channel]);
    setSelectedChannelId(channel.id);
    setChannelPanelOpen(false);
    go(`/servers/${serverId}`);
    return channel;
  }

  async function updateChannel(serverId, channelId, details) {
    const channel = await patch(`/servers/${serverId}/channels/${channelId}`, details);
    setChannels((previous) => previous.map((item) => item.id === channel.id ? channel : item));
    return channel;
  }

  async function deleteChannel(serverId, channelId) {
    await del(`/servers/${serverId}/channels/${channelId}`);
    setChannels((previous) => previous.filter((item) => item.id !== channelId));
    setSelectedChannelId((current) => current === channelId ? null : current);
  }

  async function createCategory(serverId, name) {
    const category = await post(`/servers/${serverId}/categories`, { name });
    setCategories((previous) => [...previous, category]);
    return category;
  }

  async function updateCategory(serverId, categoryId, name) {
    const category = await patch(`/servers/${serverId}/categories/${categoryId}`, { name });
    setCategories((previous) => previous.map((item) => item.id === category.id ? category : item));
    return category;
  }

  async function deleteCategory(serverId, categoryId) {
    await del(`/servers/${serverId}/categories/${categoryId}`);
    setCategories((previous) => previous.filter((item) => item.id !== categoryId));
    setChannels((previous) => previous.map((channel) => (
      channel.categoryId === categoryId ? { ...channel, categoryId: null } : channel
    )));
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
    setChannelPanelOpen(false);
    setMemberPanelOpen(false);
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

  async function getServerRoles(serverId) {
    return get(`/servers/${serverId}/roles`);
  }

  async function createServerRole(serverId, role) {
    const created = await post(`/servers/${serverId}/roles`, role);
    await refreshData();
    return created;
  }

  async function updateServerRole(serverId, roleId, role) {
    const updated = await patch(`/servers/${serverId}/roles/${roleId}`, role);
    await refreshData();
    return updated;
  }

  async function deleteServerRole(serverId, roleId) {
    await del(`/servers/${serverId}/roles/${roleId}`);
    await refreshData();
  }

  async function setMemberCustomRole(serverId, userId, roleId, assigned) {
    const path = `/servers/${serverId}/members/${userId}/roles/${roleId}`;
    if (assigned) await post(path, {});
    else await del(path);
  }

  async function getPermissionOverrides(serverId, scopeType, scopeId) {
    const query = new URLSearchParams({ scopeType, scopeId });
    return get(`/servers/${serverId}/permission-overrides?${query.toString()}`);
  }

  async function updatePermissionOverride(serverId, override) {
    return put(`/servers/${serverId}/permission-overrides`, override);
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
    categories,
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
    channelPanelOpen,
    setChannelPanelOpen,
    memberPanelOpen,
    setMemberPanelOpen,
    createServerOpen,
    setCreateServerOpen,
    setNavigateFn,
    setChannels,
    setCategories,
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
    updateChannel,
    deleteChannel,
    createCategory,
    updateCategory,
    deleteCategory,
    handleCreateDM,
    createInvite,
    joinInvite,
    removeMember,
    updateMemberRole,
    getServerRoles,
    createServerRole,
    updateServerRole,
    deleteServerRole,
    setMemberCustomRole,
    getPermissionOverrides,
    updatePermissionOverride,
    getServerBans,
    unbanMember,
    selectServer: (id) => {
      setSelectedChannelId(null);
      setSelectedDMId(null);
      setChannelPanelOpen(false);
      setMemberPanelOpen(false);
      go(`/servers/${id}`);
    },
    selectDM: (id) => {
      setSelectedChannelId(null);
      setSelectedDMId(id);
      setChannelPanelOpen(false);
      setMemberPanelOpen(false);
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
