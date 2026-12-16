# Smart Cooking 本地开发

在仓库根目录运行下列命令。Web、API 和共享包的职责见[项目架构](architecture.md)。

## 准备环境

开发和 CI 使用 [`.node-version`](../.node-version) 指定的 Node.js 和 [`package.json`](../package.json) 固定的 pnpm。已有相应版本时，克隆后跳过 fnm 和全局安装步骤。

Windows 可用 `winget install Schniz.fnm` 安装 fnm，然后在 PowerShell 执行 `fnm env --shell powershell | Out-String | Invoke-Expression`。Bash 执行 `eval "$(fnm env --shell bash)"`。

```sh
git clone https://github.com/Liranius/smart-cooking.git
cd smart-cooking
fnm install
fnm use
npm install -g pnpm@12.4.2
pnpm install --frozen-lockfile
```

## 本地演示

只体验调度时，安装依赖后直接运行 `pnpm demo`，打开 [本地演示](http://127.0.0.1:4180/demo/)。无需准备账号或启动 API。示例仅保存在内存里，刷新即重置。单独构建用 `pnpm build:demo`，输出在 `apps/web/build/demo/`，与普通版的 `dist/` 分开。部署完整应用请看[自部署指南](self-hosting.md)。

## 配置本地账号

首次启动前，复制 [`apps/api/.env.example`](../apps/api/.env.example) 为 `apps/api/.env`，已有配置时请保留。只在 API 目录中保存实际配置。

| 变量                  | 怎样填写                                                         |
| --------------------- | ---------------------------------------------------------------- |
| `OWNER_USERNAME`      | 登录使用的用户名。每个实例只有这个账号。                         |
| `OWNER_PASSWORD_HASH` | 本地密码的 Argon2 哈希。登录时输入原密码。                       |
| `JWT_SECRET`          | 至少 16 个字符的随机值。                                         |
| `DEEPSEEK_API_KEY`    | API 启动要求非空。用默认 DeepSeek 生成或调整菜谱时需要有效密钥。 |

可用以下命令为本机开发生成一组随机值。将前两行配置写入本地文件，最后显示的临时密码只用于登录。请勿把输出贴到 Issue 或提交到仓库。

```sh
pnpm --filter @smart-cooking/api exec node -e "
const { randomBytes } = require('node:crypto')
const password = randomBytes(12).toString('hex')
require('argon2').hash(password).then(hash => {
  console.log('OWNER_PASSWORD_HASH=' + hash)
  console.log('JWT_SECRET=' + randomBytes(32).toString('hex'))
  console.log('Local password = ' + password)
})"
```

使用 OpenAI 或 Claude 时，在应用的「设置」中选择服务并填写对应的 API Key。浏览器测试使用独立账号和模拟模型响应，无需配置真实模型密钥。

## 启动应用

```sh
pnpm dev
```

根命令先构建共享包，再启动 Nest 和 Vite。打开 `http://localhost:5173/smart-cooking/`，用 `http://127.0.0.1:3001/health` 检查 API，按 Ctrl+C 停止服务。API 从 `apps/api` 读取 `.env.local` 和 `.env`。修改共享包后重新运行 `pnpm build` 或重启根开发命令。

根目录启动时，shell 的 `PORT` 同时设置 API 端口和 Vite 代理目标，默认 `3001`。可用 `SMART_COOKING_API_ORIGIN` 单独指定开发或预览的 API 地址。此变量只由 Vite 进程读取。单独在 `apps/api/.env` 改端口时，需把匹配的代理地址传给 Vite。

## 工作区与依赖

从干净安装直接运行 `pnpm --filter @smart-cooking/web dev` 或 `pnpm --filter @smart-cooking/api typecheck` 时，子包会先用 Turbo 构建自己的上游包。应用的 `build`、`test` 和调度包、菜谱契约的 `typecheck` 使用相同的依赖顺序。依赖构建失败会中止当前命令。Web 子包的 `test:e2e` 复用根脚本构建 Web 和 API。

工作区启用严格 peer 依赖检查。API 显式声明与 Express 5 匹配的请求和响应类型。`pnpm-workspace.yaml` 允许 argon2 和 esbuild 安装原生组件，关闭 Nest 的安装提示、Scarf 安装统计和 Lefthook 自动安装。首次开发安装后用 `pnpm hooks:install` 启用仓库 hook。升级含安装脚本的依赖时，用冻结安装、实际登录和 Web 构建复验。

## 工程检查

在仓库根目录运行以下命令。安装 Chromium 后，检查和浏览器冒烟均可使用本地依赖与测试数据执行。

| 命令                                          | 范围与行为                                                                                                                                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`                                  | 依次检查格式、Lint、类型，执行单测并构建。源码只读，缓存和产物写入各包的 `dist/`、`.turbo/` 等目录。                                                                                                                                 |
| `pnpm format:check` / `pnpm format`           | Oxfmt 检查 / 改写源码、配置和 Markdown 文档。LLM 提示词按原文加载，锁文件和生成物由对应工具维护。                                                                                                                                    |
| `pnpm lint` / `pnpm lint:fix`                 | 根级 Oxlint 先构建共享包声明，再运行类型感知规则和 React Hooks 检查。Stylelint 对 Web 源 CSS 执行标准规则。`lint:fix` 应用可自动修复的改动，`pnpm lint:style` 可单独检查 CSS。                                                       |
| `pnpm typecheck` / `pnpm test`                | 检查应用、共享包及其配置和测试类型。Vitest 运行 API、调度和 Web 客户端用例。                                                                                                                                                         |
| `pnpm --filter @smart-cooking/web build:only` | 共享包构建完成后，单独执行 Vite 生产构建。根 `check` 在类型检查后使用此入口；独立运行 `pnpm build` 仍会校验 Web 类型。                                                                                                               |
| `pnpm test:e2e`                               | 构建 Web 和 API，预览端口默认 4173，可用 `SMART_COOKING_E2E_PORT` 改写。测试 API 使用 43198。Chromium 覆盖登录、SQLite 持久化与恢复、菜谱保存与复用、多菜调度、跨日复制、断网、窄屏重试及 PWA 图标。使用独立测试账号和模拟模型响应。 |
| `pnpm test:demo`                              | 单独构建演示版，在 4180 端口运行 Chromium，验证离线示例排程、窄屏选菜和刷新重置。                                                                                                                                                    |
| `pnpm test:webkit`                            | 使用临时持久化配置验证刷新、重启浏览器、并发打开及损坏快照保护。首次运行前执行 `pnpm --filter @smart-cooking/web exec playwright install webkit`。                                                                                   |
| `pnpm check:knowledge`                        | 单独检查知识工具测试的类型并运行 `pnpm test:knowledge`。使用临时 Git 仓库，无需安装 Basic Memory。                                                                                                                                   |
| `pnpm check:ci`                               | 依次运行 `pnpm check`、`pnpm check:knowledge`，再用本次构建执行 Chromium 测试，最后运行 `pnpm test:demo`。首次运行前执行 `pnpm --filter @smart-cooking/web exec playwright install chromium`。                                       |

`pnpm hooks:install` 安装 Lefthook。提交前按暂存文件依次运行 Oxlint、Stylelint 和 Oxfmt，并把修复写回暂存区。部分暂存文件的其余修改留在工作区。提交信息由 commitlint 按 Conventional Commits 校验，例如 `fix(web): restore recipe navigation`。GitHub 对 PR 中每个待 rebase 的提交执行同一套规则，随后全量执行类型感知检查、构建、浏览器测试及全量依赖审计。

工程例外及升级复验见[工程维护记录](engineering-maintenance.md)。开发和 CI 均无需启用 AI 工具。如需在当前工作树启用 Codex 与 Basic Memory，请按[项目知识](project-knowledge.md)运行 `pnpm knowledge:setup` 并审阅钩子。

## 应用排查

- 登录失败时，检查 API 是否已启动、用户名是否匹配，以及本地文件中的密码哈希是否完整。修改配置后重启 API。
- 页面空白时，检查浏览器开发者工具中的 Service Worker。若旧缓存影响加载，可在 Application → Service Workers 中注销该服务并联网刷新。
- 无法打开本地数据库时，关闭其他烹饪页面，确认浏览器允许本站存储数据后点「重新加载」。请保留站点数据。导入备份会覆盖当前数据库，详见[本地存储与恢复](architecture.md#本地存储与恢复)。
- 模型调用超时时，确认网络和服务可用，核对当前服务的模型名称与密钥设置，必要时切换服务。
