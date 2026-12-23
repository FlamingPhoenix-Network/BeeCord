import React from "react";
import ReactDOM from "react-dom/client";
import { Router } from "./router";
import App from "./App";
import { AppProvider } from "./context/AppContext";
import { SocketProvider } from "./context/SocketContext";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Router>
      <ErrorBoundary>
        <SocketProvider>
          <AppProvider>
            <App />
          </AppProvider>
        </SocketProvider>
      </ErrorBoundary>
    </Router>
  </React.StrictMode>
);
