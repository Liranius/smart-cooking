import { prepareDemo } from "@/demo/seed";
import { demoMode } from "@/demo-mode";
import { useToast } from "@/components/Toast";
import { useTodayStore } from "@/stores/today";
import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useCookingDay } from "@/hooks/useCookingDay";
import { markStaleSessionsImmutable } from "@/db/repositories/session.repo";
import { db } from "@/db/client";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import {
  ChefHat,
  BookOpen,
  ShoppingBasket,
  History,
  Wrench,
  Settings,
  LogOut,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/today", icon: ChefHat, label: "今日烹饪" },
  { to: "/recipes", icon: BookOpen, label: "菜谱库" },
  { to: "/ingredients", icon: ShoppingBasket, label: "食材库" },
  { to: "/history", icon: History, label: "历史" },
  { to: "/resources", icon: Wrench, label: "资源" },
  ...(demoMode ? [] : [{ to: "/settings", icon: Settings, label: "设置" }]),
];

export function Layout() {
  const { toast } = useToast();
  const { user, logout } = useAuthStore();
  const { theme, setTheme } = useThemeStore();
  const navigate = useNavigate();
  const date = useCookingDay();
  const storage = useQuery({
    queryKey: ["local-storage-ready", date],
    queryFn: async () => {
      await db.init();
      if (demoMode) await prepareDemo();
      await markStaleSessionsImmutable(date);
      return true;
    },
    staleTime: Infinity,
    retry: false,
  });

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      toast("本页已退出，未能通知服务器。请联网后再次确认登出。", "destructive");
    }
    useTodayStore.getState().reset();
    await navigate("/login");
  };

  const themeCycle = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    setTheme(next);
  };

  const ThemeIcon = theme === "light" ? Sun : theme === "dark" ? Moon : Monitor;

  return (
    <div className="flex h-screen flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:border-r border-border md:bg-card">
        <div className="flex h-14 items-center gap-2 border-b border-border px-4">
          <ChefHat className="h-5 w-5 text-primary" />
          <span className="font-semibold">Smart Cooking</span>
        </div>
        <nav className="flex-1 space-y-1 p-2">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
                  isActive
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-border p-2 space-y-1">
          <button
            onClick={themeCycle}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <ThemeIcon className="h-4 w-4" />
            主题
          </button>
          {user && (
            <button
              onClick={handleLogout}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              <LogOut className="h-4 w-4" />
              登出 ({user.username})
            </button>
          )}
        </div>
      </aside>

      {/* Mobile header */}
      <header className="flex md:hidden items-center justify-between h-12 px-4 border-b border-border bg-card shrink-0">
        <div className="flex items-center gap-2">
          <ChefHat className="h-4 w-4 text-primary" />
          <span className="font-semibold text-sm">Smart Cooking</span>
        </div>
        {!demoMode && (
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              cn(
                "p-1.5 rounded-lg",
                isActive
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )
            }
          >
            <Settings className="h-4 w-4" />
          </NavLink>
        )}
      </header>

      {/* Main content */}
      <main className="main-content flex-1 overflow-auto">
        <div className="mx-auto max-w-4xl p-4 md:p-6 lg:p-8 pb-20 md:pb-8">
          {demoMode && (
            <div className="mb-5 flex items-center justify-between gap-2 rounded-xl bg-secondary px-4 py-2 text-xs text-secondary-foreground">
              <span>
                <strong>演示模式</strong> · 刷新后重置
              </span>
              <button
                className="py-1 font-semibold underline underline-offset-4"
                onClick={() => window.location.assign(import.meta.env.BASE_URL)}
              >
                重新体验
              </button>
            </div>
          )}
          {storage.isError ? (
            <div role="alert" className="space-y-3">
              <p>
                {demoMode
                  ? "演示数据加载失败，请重新加载。"
                  : "无法打开本地数据库。请关闭其他烹饪页面，确认浏览器允许本站存储数据后重试。"}
              </p>
              <button className="underline" onClick={() => window.location.reload()}>
                重新加载
              </button>
            </div>
          ) : storage.isPending ? (
            <p role="status">正在打开本地数据库…</p>
          ) : (
            <Outlet key={date} />
          )}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-border bg-card md:hidden">
        {navItems.slice(0, 5).map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center gap-0.5 py-1.5 px-2 text-[10px]",
                isActive ? "text-primary" : "text-muted-foreground",
              )
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
