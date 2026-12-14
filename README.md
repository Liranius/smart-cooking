# Smart Cooking — 智能烹饪规划 PWA

Smart Cooking 是面向单个用户的中文烹饪规划工具。输入今天想做的几道菜，或选取已保存的菜谱，应用会根据步骤依赖和厨房资源安排一条时间轴。比如炖汤占用一个灶头时，你可以利用等待时间备菜，或用另一个灶头炒菜。

## 在线访问

https://www.liranius.com/smart-cooking/

## 功能

- 用大语言模型生成菜谱，调整食材、用量或填写修改意见后可以重新生成。
- 配置灶头、锅具和可用人手的数量，将多道菜的步骤合并排程，尽量减少等待时间。
- 对照甘特图和步骤清单烹饪，逐项标记完成，之后可在历史中查看当时的菜谱、工序和总时长。跨日记录可以复制为今日草稿，按当前厨房资源重新排程。
- 在桌面和移动端使用，支持浅色、深色和跟随系统的主题。

## 使用范围

- 每个部署使用一个预设账号，不提供注册或多用户管理。已登录的页面断网后，仍能选用已存菜谱、排程和保存烹饪状态。重新打开应用、登录和调用模型需要联网。
- 菜谱、食材、资源和烹饪记录保存在当前浏览器中，不会随账号跨设备同步。换设备前请在设置页导出 SQLite 备份。**导入会覆盖当前数据库**，如需保留原数据，请先备份。
- 排程采用启发式算法，无法保证总耗时最短。微波和烘烤等互斥功能需关联同一台互斥设备。使用前请核对时间轴及资源警告，详见[已知限制](docs/known-issues.md)。

## 技术栈

| 层      | 选型                           |
| ------- | ------------------------------ |
| 前端    | React 19 + Vite 7 + TypeScript |
| 样式    | Tailwind CSS + shadcn/ui       |
| 路由    | React Router v7                |
| 状态    | Zustand + TanStack Query       |
| 本地 DB | @sqlite.org/sqlite-wasm        |
| PWA     | vite-plugin-pwa (Workbox)      |
| 后端    | NestJS 11 + Node 24            |
| 鉴权    | JWT (httpOnly cookie) + argon2 |
| LLM     | DeepSeek / OpenAI / Claude     |
| 部署    | Nginx + PM2 + GitHub Actions   |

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

从干净安装直接运行 `pnpm --filter @smart-cooking/web dev` 或 `pnpm --filter @smart-cooking/api typecheck` 时，子包会先用 Turbo 构建自己的上游包。应用的 `build`、`test` 和调度包、菜谱契约的 `typecheck` 使用相同的依赖顺序。依赖构建失败会中止当前命令。Web 子包的 `test:e2e` 复用根脚本构建 Web 和 API。

工作区启用严格 peer 依赖检查。API 显式声明与 Express 5 匹配的请求和响应类型。`pnpm-workspace.yaml` 允许 argon2 和 esbuild 安装原生组件，关闭 Nest 的安装提示、Scarf 安装统计和 Lefthook 自动安装。首次开发安装后用 `pnpm hooks:install` 启用仓库 hook。升级含安装脚本的依赖时，用冻结安装、实际登录和 Web 构建复验。

根目录启动时，shell 的 `PORT` 同时设置 API 端口和 Vite 代理目标，默认 `3001`。可用 `SMART_COOKING_API_ORIGIN` 单独指定开发或预览的 API 地址。此变量只由 Vite 进程读取。单独在 `apps/api/.env` 改端口时，需把匹配的代理地址传给 Vite。

## 工程检查

在仓库根目录运行以下命令。安装 Chromium 后，检查和浏览器冒烟均可使用本地依赖与测试数据执行。

| 命令                                          | 范围与行为                                                                                                                                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`                                  | 依次检查格式、Lint、类型，执行单测并构建。源码只读，缓存和产物写入各包的 `dist/`、`.turbo/` 等目录。                                                                                                                                 |
| `pnpm format:check` / `pnpm format`           | Oxfmt 检查 / 改写源码、配置和 Markdown 文档。LLM 提示词按原文加载，锁文件和生成物由对应工具维护。                                                                                                                                    |
| `pnpm lint` / `pnpm lint:fix`                 | 根级 Oxlint 先构建共享包声明，再运行类型感知规则和 React Hooks 检查。Stylelint 对 Web 源 CSS 执行标准规则。`lint:fix` 应用可自动修复的改动，`pnpm lint:style` 可单独检查 CSS。                                                       |
| `pnpm typecheck` / `pnpm test`                | 检查应用、共享包、工具配置及测试类型。Vitest 运行 API、调度、Web 客户端和知识工具用例。                                                                                                                                              |
| `pnpm --filter @smart-cooking/web build:only` | 共享包构建完成后，单独执行 Vite 生产构建。根 `check` 在类型检查后使用此入口；独立运行 `pnpm build` 仍会校验 Web 类型。                                                                                                               |
| `pnpm test:e2e`                               | 构建 Web 和 API，预览端口默认 4173，可用 `SMART_COOKING_E2E_PORT` 改写。测试 API 使用 43198。Chromium 覆盖登录、SQLite 持久化与恢复、菜谱保存与复用、多菜调度、跨日复制、断网、窄屏重试及 PWA 图标。使用独立测试账号和模拟模型响应。 |
| `pnpm test:webkit`                            | 使用临时持久化配置验证刷新、重启浏览器、并发打开及损坏快照保护。首次运行前执行 `pnpm --filter @smart-cooking/web exec playwright install webkit`。                                                                                   |
| `pnpm check:ci`                               | 完整运行 `check` 并对本次构建执行浏览器冒烟。首次运行前执行 `pnpm --filter @smart-cooking/web exec playwright install chromium`。                                                                                                    |

`pnpm hooks:install` 安装 Lefthook。提交前按暂存文件依次运行 Oxlint、Stylelint 和 Oxfmt，并把修复写回暂存区。部分暂存文件的其余修改留在工作区。提交信息由 commitlint 按 Conventional Commits 校验，例如 `fix(web): restore recipe navigation`。GitHub 对 PR 中每个待 rebase 的提交执行同一套规则，随后全量执行类型感知检查、构建、浏览器测试及全量依赖审计。

Dependabot 每周检查 npm 和 GitHub Actions 更新。Oxlint 与 oxlint-tsgolint 的补丁和次版本更新优先归入同一个 PR。React、Vite、NestJS 运行时和开发工具的主版本更新按[兼容性分组](docs/engineering-maintenance.md#dependabot-配套升级)复核。

Dependabot 在 GitHub Security 中报告依赖漏洞。北京时间每周一 09:17 计划运行全量 `pnpm audit`，报告保留 30 天。每周三 10:37 检查本周是否有定时审计记录，缺失时 `Check audit schedule` 会失败。CI 中的 `pnpm audit --audit-level high` 拦截生产和开发依赖中的高危与严重漏洞。CodeQL 在 PR、目标分支推送和每周三 09:43 扫描 JavaScript/TypeScript、GitHub Actions 和 Python 发布接收程序。

仓库治理和工作区按全栈工程规范 v1.18 维护，前端沿用 React + Vite 适配。GitHub 规则匹配 `main` 和 `develop` 两个分支名，要求通过 PR、解决审查讨论、与目标分支同步，并通过必需的 `quality-gate`，仅允许 rebase 合并。当前采用单人维护策略，独立审批人数为 0。[工具链对照](docs/engineering-maintenance.md#工具链对照)记录采用决定和复查条件，[验收清单](docs/engineering-maintenance.md#验收清单)汇总检查命令、证据和剩余限制。

## 项目知识

项目使用本地 Basic Memory 0.24.1。安装 uv 后，在仓库根运行 `pnpm knowledge:setup` 和 `pnpm knowledge:doctor`。日常开发可用 `pnpm knowledge:find 持久化` 检索，交付前用 `pnpm knowledge:check --since <起始提交>` 核对来源。详见[绑定、检索和复核说明](docs/project-knowledge.md)。构建和 CI 无需安装 Python 或启动知识服务。

`pnpm test` 会执行工作区单测和根目录知识工具测试。可用 `pnpm test:knowledge` 单独验证绑定、隔离、检索和决策替代关系。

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

Web 通过 SQLite Wasm 保存业务数据，优先使用 OPFS。缺少同步文件句柄时可使用 IndexedDB 快照。快照和 SAH 池只允许一个页面打开。API 负责鉴权、校验菜谱输入与模型输出，并在服务端代填 DeepSeek 密钥。

详见[项目架构](docs/architecture.md)、[调度与资源约束](docs/architecture.md#调度与资源约束)和[本地存储与恢复](docs/architecture.md#本地存储与恢复)。

## 部署

1. 在 Debian 12 上准备 Python 3、OpenSSH、sudo、curl、tar、xz、Nginx 与 systemd。确认 HTTPS 虚拟主机已包含 `/etc/nginx/snippets/apps/*.conf`。管理员从受审查的源码执行 `sudo env DEPLOY_SSH_USER="$DEPLOY_SSH_USER" bash infra/deploy/server-bootstrap.sh /path/to/deploy.pub`，安装应用运行时、服务和受限发布账号。更改服务器接收程序时重新执行此命令。
2. 配置服务器的生产环境文件和 GitHub 的 `production` 环境，详见[生产部署凭据](docs/SECRETS.md)。API 和 Web 的线上目录与 `/opt/smart-cooking/releases` 须位于支持 Linux 目录交换的同一文件系统。
3. PR 合入 `main` 后，成功的 CI 自动触发 Deploy。它发布同一次 CI 的 Web 和 API 产物，验证公网登录入口和健康接口。手动重发可执行 `gh workflow run deploy.yml --ref main -f run_id=<当前 main 成功的 push CI 编号>`。
4. 激活检查失败会还原上一版 API、Web 和 Nginx 配置。最近三次成功发布的备份保存在 `/opt/smart-cooking/releases/ci-*`，其中 `.published` 记录发布 SHA，`api/` 和 `web/` 保存切换前的内容。

## 故障排查

| 问题       | 检查                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------- |
| API 502    | `systemctl status smart-cooking-api` 和 `journalctl -u smart-cooking-api` 查看服务状态与日志 |
| 页面空白   | DevTools → Application → Service Worker → Unregister, 刷新                                   |
| 数据库异常 | 设置页 → 导出备份 → 重新导入                                                                 |
| LLM 超时   | 检查 `DEEPSEEK_API_KEY` 环境变量，或切换 provider                                            |
| Nginx 502  | `sudo nginx -t && sudo systemctl reload nginx`                                               |
