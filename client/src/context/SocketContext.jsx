import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useApp } from "./AppContext";

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useApp();
  const apiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/api\/?$/, "");
  const url = import.meta.env.VITE_SOCKET_URL || apiUrl || "/";
  const [socket] = useState(() => io(url, {
    transports: ["websocket", "polling"],
    withCredentials: true,
    autoConnect: false,
  }));

  useEffect(() => {
    if (user) socket.connect();
    else socket.disconnect();
  }, [socket, user]);

  useEffect(() => () => socket.disconnect(), [socket]);

  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used within SocketProvider");
  return ctx;
}
