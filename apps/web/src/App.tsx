import { demoMode } from "@/demo-mode";
import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth";
import { Button } from "@/components/ui/button";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/Toast";
import { Layout } from "@/components/Layout";
import { RequireAuth } from "@/components/RequireAuth";
import { LoginPage } from "@/pages/Login";
import { TodayPage } from "@/pages/Today";
import { RecipesPage } from "@/pages/Recipes";
import { IngredientsPage } from "@/pages/Ingredients";
import { HistoryPage } from "@/pages/History";
import { ResourcesPage } from "@/pages/Resources";
import { SettingsPage } from "@/pages/Settings";

const router = createBrowserRouter(
  [
    {
      path: "/login",
      element: demoMode ? <Navigate to="/today" replace /> : <LoginPage />,
    },
    {
      path: "/",
      element: demoMode ? (
        <Layout />
      ) : (
        <RequireAuth>
          <Layout />
        </RequireAuth>
      ),
      children: [
        { index: true, element: <Navigate to="/today" replace /> },
        { path: "today", element: <TodayPage /> },
        { path: "recipes", element: <RecipesPage /> },
        { path: "ingredients", element: <IngredientsPage /> },
        { path: "history", element: <HistoryPage /> },
        { path: "resources", element: <ResourcesPage /> },
        {
          path: "settings",
          element: demoMode ? <Navigate to="/today" replace /> : <SettingsPage />,
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") },
);

export function App() {
  const checkFailed = useAuthStore((state) => state.checkFailed);
  const checkAuth = useAuthStore((state) => state.checkAuth);

  useEffect(() => {
    if (!checkFailed) return;
    const retry = () => {
      void checkAuth();
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [checkFailed, checkAuth]);

  if (checkFailed)
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-sm space-y-4 text-center">
          <h1 className="text-xl font-semibold">暂时无法确认登录状态</h1>
          <p role="alert" className="text-sm text-muted-foreground">
            重新打开应用需要联网验证。本地数据已保留，恢复联网后会自动重试。
          </p>
          <Button onClick={() => void checkAuth()}>重新验证</Button>
        </div>
      </main>
    );

  return (
    <ThemeProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ThemeProvider>
  );
}
