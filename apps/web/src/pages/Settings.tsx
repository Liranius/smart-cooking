import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Settings, Sun, Moon, Monitor } from "lucide-react";
import { useThemeStore } from "@/stores/theme";
import { Button } from "@/components/ui/button";

export function SettingsPage() {
  const { theme, setTheme } = useThemeStore();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">设置</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Settings className="h-5 w-5" />
            外观
          </CardTitle>
          <CardDescription>
            切换亮色 / 暗色 / 跟随系统主题。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Button
              variant={theme === "light" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("light")}
            >
              <Sun className="mr-2 h-4 w-4" />
              亮色
            </Button>
            <Button
              variant={theme === "dark" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("dark")}
            >
              <Moon className="mr-2 h-4 w-4" />
              暗色
            </Button>
            <Button
              variant={theme === "system" ? "default" : "outline"}
              size="sm"
              onClick={() => setTheme("system")}
            >
              <Monitor className="mr-2 h-4 w-4" />
              跟随系统
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>关于</CardTitle>
          <CardDescription>Smart Cooking v0.1.0</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            LLM 未被广泛采用前，互联网中餐菜谱的数据挖掘与收集整理高度依赖大量人力（如美食杰、下厨房等平台的早期运营）。
            以 LLM 赋能家庭烹饪规划，使用户能以较小的成本生成较优的调度计划。
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
