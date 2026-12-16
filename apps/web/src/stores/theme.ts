import { demoMode } from "@/demo-mode";
import { create } from "zustand";

type Theme = "light" | "dark" | "system";

interface ThemeState {
  theme: Theme;
  resolved: "light" | "dark";
  setTheme: (theme: Theme) => void;
}

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolveTheme(theme: Theme): "light" | "dark" {
  if (theme === "system") return getSystemTheme();
  return theme;
}

function applyTheme(resolved: "light" | "dark") {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(resolved);
}

const stored = (
  !demoMode && typeof localStorage !== "undefined" ? localStorage.getItem("sc-theme") : null
) as Theme | null;
const initialTheme: Theme = stored ?? "system";
const initialResolved = resolveTheme(initialTheme);

// Apply immediately to prevent flash
if (typeof document !== "undefined") {
  applyTheme(initialResolved);
}

export const useThemeStore = create<ThemeState>((set, _get) => ({
  theme: initialTheme,
  resolved: initialResolved,
  setTheme: (theme: Theme) => {
    const resolved = resolveTheme(theme);
    applyTheme(resolved);
    if (!demoMode) localStorage.setItem("sc-theme", theme);
    set({ theme, resolved });
  },
}));

// Listen for system theme changes
if (typeof window !== "undefined") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    const { theme, setTheme } = useThemeStore.getState();
    if (theme === "system") {
      setTheme("system");
    }
  });
}
