import { useQueryClient } from "@tanstack/react-query";
import { useTodayStore } from "@/stores/today";
import { useState } from "react";
import {
  Sun,
  Moon,
  Monitor,
  Download,
  Upload,
  Database,
  Cpu,
  CheckCircle,
  XCircle,
  Loader2,
} from "lucide-react";
import { useThemeStore } from "@/stores/theme";
import { useLlmSettings, useSaveLlmSettings } from "@/hooks/queries/useAppSettings";
import type { LlmSettings } from "@/db/repositories/app-setting.repo";
import { downloadDatabase, importDatabase } from "@/db/export-import";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/Toast";
import { api } from "@/api/client";

export function SettingsPage() {
  const qc = useQueryClient();
  const { theme, setTheme } = useThemeStore();
  const { data: llmSettings, isLoading: llmLoading } = useLlmSettings();
  const saveLlm = useSaveLlmSettings();
  const { toast } = useToast();

  const [draft, setDraft] = useState<LlmSettings>({});
  const provider = draft.provider ?? llmSettings?.provider ?? "deepseek";
  const apiKey = draft.apiKey ?? llmSettings?.apiKey ?? "";
  const model = draft.model ?? llmSettings?.model ?? "";
  const baseUrl = draft.baseUrl ?? llmSettings?.baseUrl ?? "";
  const [saving, setSaving] = useState(false);
  const [healthOk, setHealthOk] = useState<boolean | null>(null);
  const [healthChecking, setHealthChecking] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleSaveLlm = async () => {
    setSaving(true);
    try {
      await saveLlm.mutateAsync({ provider, apiKey, model, baseUrl });
      setDraft((current) => (current === draft ? {} : current));
      toast("LLM 配置已保存");
    } catch {
      toast("保存失败", "destructive");
    }
    setSaving(false);
  };

  const handleExport = async () => {
    try {
      await downloadDatabase();
      toast("数据库已导出");
    } catch {
      toast("导出失败", "destructive");
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm("导入将覆盖当前所有数据（菜谱、食材、历史记录），是否继续？")) {
      e.target.value = "";
      return;
    }

    setImporting(true);
    try {
      const ok = await importDatabase(file);
      if (ok) {
        useTodayStore.getState().reset();
        setDraft({});
        await qc.resetQueries();
        toast("数据已导入，请刷新页面查看");
      } else {
        toast("导入失败", "destructive");
      }
    } catch {
      toast("导入失败", "destructive");
    }
    setImporting(false);
    e.target.value = "";
  };

  const checkHealth = async () => {
    setHealthChecking(true);
    try {
      await api.get("/health");
      setHealthOk(true);
    } catch {
      setHealthOk(false);
    }
    setHealthChecking(false);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">设置</h1>

      {/* ── LLM Provider ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cpu className="h-4 w-4" />
            LLM 配置
          </CardTitle>
          <CardDescription>选择 AI 服务提供商，用于菜谱生成。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>提供商</Label>
            <Select
              value={provider}
              onChange={(e) => setDraft({ ...draft, provider: e.target.value })}
            >
              <option value="deepseek">DeepSeek（默认）</option>
              <option value="openai">OpenAI</option>
              <option value="claude">Claude</option>
            </Select>
          </div>

          {provider !== "deepseek" && (
            <div className="space-y-2">
              <Label>API Key</Label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder={provider === "openai" ? "sk-..." : "sk-ant-..."}
              />
              <p className="text-xs text-muted-foreground">
                DeepSeek 使用服务端环境变量中的 API Key，无需填写。
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>模型（可选）</Label>
            <Input
              value={model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder={
                provider === "deepseek"
                  ? "deepseek-chat"
                  : provider === "openai"
                    ? "gpt-4o-mini"
                    : "claude-3-5-haiku-latest"
              }
            />
          </div>

          <div className="space-y-2">
            <Label>Base URL（可选）</Label>
            <Input
              value={baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="留空使用默认地址"
            />
          </div>

          <Button onClick={handleSaveLlm} disabled={saving || llmLoading}>
            {saving ? "保存中..." : "保存 LLM 配置"}
          </Button>
        </CardContent>
      </Card>

      {/* ── Theme ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {theme === "light" ? (
              <Sun className="h-4 w-4" />
            ) : theme === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
            外观
          </CardTitle>
          <CardDescription>切换亮色 / 暗色 / 跟随系统主题。</CardDescription>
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

      {/* ── Database Export / Import ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-4 w-4" />
            数据管理
          </CardTitle>
          <CardDescription>导出数据库为 SQLite 文件备份，或从备份文件恢复。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="mr-2 h-4 w-4" />
              导出数据库
            </Button>
            <label className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 cursor-pointer">
              {importing ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  导入中...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  导入数据库
                </>
              )}
              <input
                type="file"
                accept=".sqlite,.db,.sqlite3"
                onChange={handleImport}
                className="hidden"
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">导入将覆盖现有数据，建议先导出备份。</p>
        </CardContent>
      </Card>

      {/* ── Health ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">后端状态</CardTitle>
          <CardDescription>API 服务健康检查。</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={checkHealth} disabled={healthChecking}>
              {healthChecking ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  检查中...
                </>
              ) : (
                "检查连接"
              )}
            </Button>
            {healthOk === true && (
              <Badge variant="default" className="gap-1">
                <CheckCircle className="h-3 w-3" />
                在线
              </Badge>
            )}
            {healthOk === false && (
              <Badge variant="destructive" className="gap-1">
                <XCircle className="h-3 w-3" />
                离线
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ── About ── */}
      <Card>
        <CardHeader>
          <CardTitle>关于 Smart Cooking</CardTitle>
          <CardDescription>版本 0.1.0</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            Smart Cooking
            使用大语言模型生成菜谱，根据步骤依赖和厨房资源安排多道菜的工序。调度算法尽量缩短总耗时，无法保证用时最短。
          </p>
          <p>菜谱和烹饪记录保存在当前浏览器中。登录和调用大语言模型需要联网。</p>
          <p className="text-xs mt-3">Built with React + Vite + NestJS + SQLite Wasm</p>
        </CardContent>
      </Card>
    </div>
  );
}
