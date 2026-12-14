import { create } from "zustand";
import { ApiRequestError, authApi, type UserInfo, type LoginRequest } from "@/api/client";

interface AuthState {
  user: UserInfo | null;
  loading: boolean;
  checkFailed: boolean;
  error: string | null;

  login: (data: LoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  checkFailed: false,
  error: null,

  login: async (data: LoginRequest) => {
    set({ loading: true, error: null });
    try {
      const user = await authApi.login(data);
      set({ user, loading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : "登录失败，请重试";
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
    set({ loading: true, checkFailed: false });
    try {
      const user = await authApi.me();
      if (typeof user?.username !== "string" || !user.username) throw new Error("登录状态响应无效");
      set({ user, loading: false });
    } catch (error) {
      const rejected =
        error instanceof ApiRequestError && (error.status === 401 || error.status === 403);
      set({ user: null, loading: false, checkFailed: !rejected });
    }
  },

  clearError: () => set({ error: null }),
}));
