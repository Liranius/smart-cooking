# Smart Cooking — 智能烹饪规划 PWA

基于 LLM 的烹饪规划工具。输入今天想做的菜，自动生成总耗时最短的多菜烹饪工序。

## 在线访问

https://www.liranius.com/smart-cooking/

## 功能

- 多道菜同时规划：输入菜名 → LLM 生成结构化菜谱 → 调度算法计算最优工序
- 食材管理：Tag 式勾选/反选/添加 → 重生成菜谱
- 烹饪执行：甘特图时间轴 + 步骤清单 + 进度追踪
- 本地持久化：SQLite Wasm（OPFS），离线可用
- 资源管理：厨房工具/设备配置（含互斥设备如微烤一体机）
- 数据导出/导入：标准 SQLite 格式

## 技术栈

| 层      | 选型                               |
| ------- | ---------------------------------- |
| 前端    | React 18 + Vite 5 + TypeScript     |
| 样式    | Tailwind CSS + shadcn/ui           |
| 路由    | React Router v6                    |
| 状态    | Zustand + TanStack Query           |
| 本地 DB | @sqlite.org/sqlite-wasm (OPFS VFS) |
| PWA     | vite-plugin-pwa (Workbox)          |
| 后端    | NestJS 10 + Node 24                |
| 鉴权    | JWT (httpOnly cookie) + argon2     |
| LLM     | DeepSeek / OpenAI / Claude         |
| 部署    | Nginx + PM2 + GitHub Actions       |

## 快速开始（开发）

开发和 CI 使用 `.node-version` 中的 Node 版本和 `package.json` 中固定的 pnpm 12.4.2。Windows 可用 `winget install Schniz.fnm` 安装 fnm，然后在 PowerShell 执行 `fnm env --shell powershell | Out-String | Invoke-Expression`。Bash 执行 `eval "$(fnm env --shell bash)"`。在仓库根目录执行 `fnm install`、`fnm use` 切换到项目版本。使用 `npm install -g pnpm@12.4.2` 安装包管理器。首次部署或从 Node 20 升级时，先在服务器准备 Node 24.21+（24.x）和相同版本的 pnpm。

```bash
# 在仓库根目录执行。Windows PowerShell 也支持 cp。
pnpm install --frozen-lockfile
cp apps/api/.env.example apps/api/.env
# 按示例填写 JWT_SECRET、OWNER_USERNAME、OWNER_PASSWORD_HASH 和 DEEPSEEK_API_KEY
pnpm dev
```

根命令先构建共享包，再启动 Nest 和 Vite。打开 `http://localhost:5173/smart-cooking/`，用 `http://127.0.0.1:3001/health` 检查 API，按 Ctrl+C 停止服务。API 从 `apps/api` 读取 `.env.local` 和 `.env`。修改共享包后重新运行 `pnpm build` 或重启根开发命令。

工作区启用严格 peer 依赖检查。API 显式声明与 Express 4 匹配的请求和响应类型。`pnpm-workspace.yaml` 允许 argon2 和 esbuild 安装原生组件，关闭 Nest 的安装提示与 Lefthook 自动安装。首次开发安装后用 `pnpm hooks:install` 启用仓库 hook。升级含安装脚本的依赖时，用冻结安装、实际登录和 Web 构建复验。

根目录启动时，shell 的 `PORT` 同时设置 API 端口和 Vite 代理目标，默认 `3001`。可用 `SMART_COOKING_API_ORIGIN` 单独指定开发或预览的 API 地址。此变量只由 Vite 进程读取。单独在 `apps/api/.env` 改端口时，需把匹配的代理地址传给 Vite。

## 工程检查

在仓库根目录运行以下命令。安装 Chromium 后，检查和浏览器冒烟均可使用本地依赖与测试数据执行。

| 命令                                          | 范围与行为                                                                                                                                                                                                           |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                  | 依次检查格式、Lint、类型，执行单测并构建。源码只读，缓存和产物写入各包的 `dist/`、`.turbo/` 等目录。                                                                                                                 |
| `pnpm format:check` / `pnpm format`           | Oxfmt 检查 / 改写源码、配置和 Markdown 文档。LLM 提示词按原文加载，锁文件和生成物由对应工具维护。                                                                                                                    |
| `pnpm lint` / `pnpm lint:fix`                 | 根 Oxlint 配置覆盖应用、共享包和工程脚本。类型感知引擎检查悬空 Promise，React 同时检查 Hooks 和依赖数组。`lint:fix` 会修改可自动修复的问题。                                                                         |
| `pnpm typecheck` / `pnpm test`                | 检查应用、共享包及测试类型。Vitest 执行 API、调度算法和 Web 客户端用例。                                                                                                                                             |
| `pnpm --filter @smart-cooking/web build:only` | 共享包构建完成后，单独执行 Vite 生产构建。根 `check` 在类型检查后使用此入口；独立运行 `pnpm build` 仍会校验 Web 类型。                                                                                               |
| `pnpm test:e2e`                               | 构建 Web 和 API，在专用端口 4173、43198 启动预览与测试 API。Chromium 验证未登录跳转、真实 Cookie 登录、受保护接口，SQLite 食材持久化、跨会话备份恢复、损坏备份回滚及 PWA 图标。测试使用独立凭据，无需真实 LLM 密钥。 |
| `pnpm check:ci`                               | 完整运行 `check` 并对本次构建执行浏览器冒烟。首次运行前执行 `pnpm --filter @smart-cooking/web exec playwright install chromium`。                                                                                    |

`pnpm hooks:install` 在当前仓库安装 Lefthook。提交前对整个工作目录运行只读的格式和 Lint 检查，错误会阻止提交，部分暂存的文件由开发者自行修复、暂存。GitHub Actions 对 `develop` 和 `main` 的推送及目标为这两个分支的 PR 运行 `check:ci`，浏览器失败时保留 trace。

工程约定参考 `ai-workflow-research/docs/全栈工程` v1.14 的 monorepo、前端通用、React 和 Vite 规范。GitHub 对 `main` 和 `develop` 要求通过 PR、解决审查讨论、与目标分支同步，并通过必需的 `quality-gate`，仅允许 rebase 合并。当前采用单人维护策略，独立审批人数为 0。指定工具、保留的选型、GitHub 扫描状态和兼容例外见[工程维护记录](docs/engineering-maintenance.md)。

## 项目结构

```
smart-cooking/
├── apps/
│   ├── web/        # React PWA
│   └── api/        # NestJS LLM Gateway
├── packages/
│   ├── shared-types/   # 领域类型定义
│   ├── recipe-schema/  # LLM I/O Zod Schema
│   ├── scheduler/      # RCPSP 调度算法（纯函数）
│   └── sqlite-schema/  # SQLite DDL + 行类型
├── infra/
│   ├── nginx/          # Nginx snippet
│   └── deploy/         # 部署脚本
├── .github/workflows/  # CI/CD
└── docs/               # 文档
```

## 架构概览

参见 [BLUEPRINT.md](BLUEPRINT.md) 获取完整架构设计与编码计划。

- **数据全在前端**：业务数据仅落 SQLite Wasm，后端无业务数据库
- **后端仅作 LLM Gateway**：鉴权 + 转发 + 校验 + 代填 DeepSeek key
- **调度算法纯函数**：RCPSP List Scheduling + Critical Path Priority
- **不可变历史**：已生成菜谱、跨日 session 不可修改

## 部署

1. 服务器初始化：`sudo bash infra/deploy/server-bootstrap.sh`
2. 配置 GitHub Secrets（见 [docs/SECRETS.md](docs/SECRETS.md)）
3. 通过 PR 合入 `main`。该分支的 CI 完成检查，并在隔离目录安装和启动 API 发布包后，部署工作流使用同一次 CI 生成的 Web 和 API 产物。手动重发时须指定成功的 `main` 推送 CI 运行编号。

## 故障排查

| 问题       | 检查                                                       |
| ---------- | ---------------------------------------------------------- |
| API 502    | `pm2 logs smart-cooking-api` 查看后端日志                  |
| 页面空白   | DevTools → Application → Service Worker → Unregister, 刷新 |
| 数据库异常 | 设置页 → 导出备份 → 重新导入                               |
| LLM 超时   | 检查 `DEEPSEEK_API_KEY` 环境变量，或切换 provider          |
| Nginx 502  | `sudo nginx -t && sudo systemctl reload nginx`             |
