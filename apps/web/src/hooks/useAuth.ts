import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth";

export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const error = useAuthStore((s) => s.error);
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);
  const clearError = useAuthStore((s) => s.clearError);

  useEffect(() => {
    if (loading && !user) {
      void checkAuth();
    }
  }, [loading, user, checkAuth]);

  return { user, loading, error, login, logout, checkAuth, clearError };
}
