import { demoMode } from "@/demo-mode";
import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { useAuthStore } from "./stores/auth";
import "./index.css";

// This client only runs local SQLite operations. Auth and model calls use the
// HTTP client directly and must never queue for replay on reconnect.
const localQueryClient = new QueryClient({
  defaultOptions: {
    mutations: { networkMode: "always" },
    queries: {
      networkMode: "always",
      staleTime: 30_000,
      retry: 1,
    },
  },
});

if (!demoMode) void useAuthStore.getState().checkAuth();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={localQueryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
