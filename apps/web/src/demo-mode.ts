// Vite replaces MODE at build time, including in the SQLite worker.
// URLs, cookies and runtime settings never select the demo.
export const demoMode = import.meta.env.MODE === "demo";
