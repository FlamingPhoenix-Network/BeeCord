import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";

const SocketContext = createContext(null);

const mockSocket = {
  on: () => {},
  off: () => {},
  emit: () => {},
  disconnect: () => {},
};

export function SocketProvider({ children }) {
  const url = import.meta.env.VITE_SOCKET_URL || "/";
  const [socket, setSocket] = useState(() => {
    try {
      return io(url, { transports: ["websocket", "polling"] });
    } catch (e) {
      console.error("Failed to create socket:", e);
      return mockSocket;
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
  if (!ctx) return mockSocket;
  return ctx;
}
