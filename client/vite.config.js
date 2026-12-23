import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages project site base path: /<repo>/
// For org/user pages served at root, set VITE_BASE_PATH="/"
const base = process.env.VITE_BASE_PATH || "/BeeCord/";
const apiTarget = process.env.VITE_API_TARGET || "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  base,
  server: {
    port: 5173,
    proxy: {
      "/api": apiTarget,
      "/socket.io": {
        target: apiTarget,
        ws: true,
      },
    },
  },
});
