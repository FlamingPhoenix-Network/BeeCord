import { createContext, useContext, useState, useEffect } from "react";
import { get, post } from "../api";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [servers, setServers] = useState([]);
  const [channels, setChannels] = useState([]);
  const [dms, setDms] = useState([]);
  const [selectedChannelId, setSelectedChannelId] = useState(null);
  const [selectedDMId, setSelectedDMId] = useState(null);
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [navigateFn, setNavigateFn] = useState(null);

  useEffect(() => {
    init();
  }, []);

  async function init() {
    try {
      const [srvList, dmList] = await Promise.all([
        get("/api/servers"),
        get("/api/dms/demo"),
      ]);
      setServers(srvList);
      setDms(dmList);
      setUser({ id: "demo", username: "beekeeper" });
    } catch (e) {
      console.error("init error:", e);
      setUser({ id: "demo", username: "beekeeper" });
    } finally {
      setLoading(false);
    }
  }

  function go(path) {
    if (navigateFn) navigateFn(path);
  }

  async function handleCreateServer({ name, description }) {
    try {
      const server = await post("/api/servers", {
        name,
        description,
        ownerId: "demo",
      });
      setServers((prev) => [...prev, server]);
      setCreateServerOpen(false);
      go(`/servers/${server.id}`);
    } catch (e) {
      console.error("create server error:", e);
      setCreateServerOpen(false);
    }
  }

  async function handleCreateChannel(serverId, { name, topic }) {
    try {
      const channel = await post(`/api/servers/${serverId}/channels`, {
        name,
        topic,
      });
      setChannels((prev) => [...prev, channel]);
      setSelectedChannelId(channel.id);
      go(`/servers/${serverId}`);
    } catch (e) {
      console.error("create channel error:", e);
    }
  }

  async function handleCreateDM(otherUserId) {
    try {
      const dm = await post("/api/dms", { userId: "demo", otherUserId });
      setDms((prev) => [...prev, dm]);
      setSelectedDMId(dm.id);
      go(`/dm/${dm.id}`);
    } catch (e) {
      console.error("create dm error:", e);
    }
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
    loading,
    createServerOpen,
    setCreateServerOpen,
    setNavigateFn,
    setChannels,
    setDms,
    handleCreateServer,
    handleCreateChannel,
    handleCreateDM,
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
  const ctx = useContext(AppContext);
  if (!ctx) {
    // Return safe defaults instead of throwing
    return {
      user: null,
      servers: [],
      channels: [],
      dms: [],
      selectedChannelId: null,
      setSelectedChannelId: () => {},
      selectedDMId: null,
      setSelectedDMId: () => {},
      loading: true,
      createServerOpen: false,
      setCreateServerOpen: () => {},
      setNavigateFn: () => {},
      setChannels: () => {},
      setDms: () => {},
      handleCreateServer: () => {},
      handleCreateChannel: () => {},
      handleCreateDM: () => {},
      selectServer: () => {},
      selectDM: () => {},
    };
  }
  return ctx;
}
