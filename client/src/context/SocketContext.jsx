import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const url = import.meta.env.VITE_SOCKET_URL || "/";
  const [socket, setSocket] = useState(() => {
    try {
      return io(url, { transports: ["websocket", "polling"] });
    } catch (e) {
      console.error("Failed to create socket:", e);
      return null;
    }
  });

  useEffect(() => {
    return () => socket?.disconnect();
  }, [socket]);

  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used within SocketProvider");
  return ctx;
}
