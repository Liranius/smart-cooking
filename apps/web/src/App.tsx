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
      element: <LoginPage />,
    },
    {
      path: "/",
      element: (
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
        { path: "settings", element: <SettingsPage /> },
      ],
    },
  ],
  { basename: "/smart-cooking" },
);

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </ThemeProvider>
  );
}
