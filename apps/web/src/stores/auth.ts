import { create } from "zustand";
import { authApi, type UserInfo, type LoginRequest } from "@/api/client";

interface AuthState {
  user: UserInfo | null;
  loading: boolean;
  error: string | null;

  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  error: null,

  login: async (data: LoginRequest) => {
    set({ loading: true, error: null });
    try {
      const user = await authApi.login(data);
      set({ user, loading: false });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "登录失败，请重试";
      set({ error: message, loading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await authApi.logout();
    } finally {
      set({ user: null });
    }
  },

  checkAuth: async () => {
    set({ loading: true });
    try {
      const user = await authApi.me();
      set({ user, loading: false });
    } catch {
      set({ user: null, loading: false });
    }
  },

  clearError: () => set({ error: null }),
}));
