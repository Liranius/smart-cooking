# 工程维护记录

日常命令见[本地开发](development.md#工程检查)。维护人 Liranius，工程基线 v1.18。下次例行复查为 2027-03-02，此后每季度复查。遇到安全修复、运行时支持周期变化、主版本升级或下列移除条件时提前复查，在同一 PR 说明决定与验证结果。

## 仓库检查

`main` 和 `develop` 通过 PR 更新。合并前需与目标分支同步、解决审查讨论并通过 `quality-gate`，仅允许 rebase 合并。单人维护期间独立审批人数为 0。

以下时间按北京时间列出，实际启动时间以 GitHub Actions 记录为准。

- [Dependabot](../.github/dependabot.yml) 每周检查 npm 和 GitHub Actions 更新。Oxlint 与 oxlint-tsgolint 的补丁和次版本更新优先归入同一个 PR。主版本升级见[配套升级](#dependabot-配套升级)。
- 周一 09:17 运行[依赖审计](../.github/workflows/dependency-audit.yml)，保留报告 30 天。周三 10:37 [检查定时审计](../.github/workflows/check-audit-schedule.yml)是否已运行，缺少当周记录时检查失败。
- 周三 09:43 以及 PR 和目标分支推送时，[CodeQL](../.github/workflows/codeql.yml) 扫描 JavaScript/TypeScript、GitHub Actions 和 Python 发布接收程序。

[CI](../.github/workflows/ci.yml) 逐条检查 PR 中的非合并提交，执行 `pnpm audit --audit-level high`、工具链与部署脚本测试、`pnpm check:ci` 和发布归档验收。GitHub 同时启用 Dependabot 告警、Secret Scanning 和 Push Protection。维护者核查告警和审计报告，依赖更新经 PR 审查，自动安全更新保持关闭。

定时审计检查只统计周一 UTC 零点以来的 `schedule` 事件。手动运行不能补足缺失记录。已触发的审计失败由原工作流报告。若检查查询失败，核对 Actions 读取权限与 API 可用性。

## 工具链与复验

- **运行时和构建**。Node 24.21.0、pnpm 12.4.2，工作区采用 hoisted 布局、严格 peer 检查和按包许可的原生安装脚本。Turbo 按依赖顺序构建和缓存共享包。升级时同步核对 `.node-version`、根 `package.json` 和服务器初始化脚本。运行冻结安装及 `bash scripts/check-node-range.sh <不兼容版本的 Node 可执行文件所在目录>`，验证安装、run 和 exec 拒绝越界版本。
- **类型与框架**。Web 和共享包使用 TypeScript 5.9，NestJS 12 的 API 使用 TypeScript 6。独立运行 tsc。升级 React 19 时一起核对 React DOM、类型和图标库，检查 React Router 7 导航返回值。升级 Vite 8 时核对 React 插件、ESM 配置、Worker、Wasm 和 PWA。Zod 4 的声明依赖 `URL`，升级后复查共享包的 DOM 声明需求。升级 NestJS 或 Joi 18 时用[配置测试](../apps/api/src/config/env.schema.spec.ts)验证额外变量、端口转换、默认值和错误汇总。
- **格式、Lint 与提交**。Oxfmt 负责排版。Oxlint 在共享声明构建后做类型感知检查，Stylelint 检查 Web CSS，仅为 Tailwind 的 `@tailwind` 和 `@apply` 放宽指令校验。移除相应指令后恢复标准规则。Lefthook 对暂存文件依次运行文件级 Oxlint、Stylelint、Oxfmt 并重新暂存。commitlint 使用 Conventional Commits，关闭默认消息豁免。修改后运行 `bash scripts/check-lint-rules.sh` 和 `bash scripts/check-git-hooks.sh`，覆盖悬空 Promise、React Hooks、浏览器边界、部分暂存、重命名、删除和非法提交。
- **测试**。`pnpm check` 覆盖应用与共享包的类型、Vitest 测试和构建，也检查仓库格式与 Lint。`pnpm check:ci` 追加[可选知识工具](project-knowledge.md)的独立类型检查和测试，以及普通版和演示版各自的 Chromium 端到端测试。请求拦截应在首次导航前注册。涉及持久化、Service Worker 或跨源隔离时再跑 `pnpm test:webkit`。
- **发布**。CI 在 Linux 隔离目录解包 API，安装生产依赖，经发布入口请求 `/health`。变更部署流程后运行 `bash scripts/check-nginx-apply.sh` 和 `bash scripts/check-release-activation.sh`，核对[发布与回退](deployment.md)。更新 Actions 时核实上游版本与完整提交 SHA。变更门禁时用独立 PR 复验失败、跳过、取消、落后于基线和修复后的合并状态，核对必需检查来源及绕过权限。

## 已接受的例外

| 范围                                                                          | 原因和影响                                                                                                                                                                    | 复查与移除条件                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/tsconfig.node.json` 的 `skipLibCheck`                               | Playwright 等依赖的声明引用 DOM 类型。工具配置只载入 ES 和 Node 全局，以便识别脚本中误用的 `document`。                                                                       | 升级浏览器工具后，在 Web 目录执行 `pnpm exec tsc -p tsconfig.node.json --skipLibCheck false`。在保留 Node 环境边界的情况下通过即可删除。Web 页面、Web 单测和四个共享包的产品源码均启用声明检查。 |
| `packages/scheduler/tests/tight-dependency.test.ts` 的单行 `@ts-expect-error` | 该用例刻意构造缺少 `tight` 字段的旧数据，验证存量菜谱调度。生产类型要求此字段。                                                                                               | 修改持久化格式或结束对旧格式的支持时复查。运行 `pnpm --filter @smart-cooking/scheduler test` 和该包的类型检查。                                                                                  |
| Oxfmt 排除 `apps/api/src/modules/llm/prompts/*.md`                            | 提示词模板作为运行时输入，自动排版可改变发送给模型的文本。普通项目文档纳入格式检查，文档内代码示例保留原文。                                                                  | 修改提示词加载方式时复查。锁文件由 pnpm 生成，构建产物、依赖、个人配置等的完整排除范围见根 `.oxfmtrc.json`。                                                                                     |
| Oxfmt 排除 `tools/knowledge/skills/bm-*/**`                                   | 保留上游五个官方技能、图标和许可的原始内容。项目自有技能、知识脚本、测试、笔记和 schema 继续检查。                                                                            | 更新时对照[来源和许可](../THIRD_PARTY_NOTICES.md)逐文件校验。停止分发原文或上游内容可无差异格式化时移除，再运行 `pnpm format:check`。                                                            |
| Git 忽略本地知识工具副本                                                      | 仅限根 `.codex/` 的 basic-memory.json、config.toml、hooks.json 和 `.agents/skills/` 下安装器列出的六个技能目录。个人改动不会随 PR 发布，共享改动应提交到 `tools/knowledge/`。 | 用 `pnpm check:knowledge` 复验安装、冲突保护及 Git 状态。若停用工作树安装，先迁出本地自定义内容，再移除对应忽略规则。                                                                            |
| Git 忽略本机交接记录                                                          | 仅忽略 `docs/knowledge/codex/smart-cooking/Codex checkpoint - *.md`，其中含本机路径与会话标识。决策和模板仍受版本管理。                                                       | 用 `git check-ignore -v` 对照示例交接文件与 `docs/knowledge/codex/decisions/browser-storage.md`，再运行 `pnpm format:check`。交接迁出工作树或不再含本机信息时复查并移除。                        |
| Docker 构建上下文                                                             | [自部署镜像清单](../infra/self-host/Dockerfile.dockerignore)仅纳入应用、共享包、构建脚本和 Nginx 配置。排除私有环境文件、工作树工具、依赖和构建产物，新增构建输入需同步纳入。 | 用 `bash scripts/check-self-host.sh` 从源码验证构建及登录。改用独立发布包作为上下文且确认不会发送本地配置后，可移除这份清单。                                                                    |

### Dependabot 配套升级

Oxlint 对 oxlint-tsgolint 有最低 peer 版本要求。两者的补丁和次版本优先成组更新。主版本按 React、Vite、NestJS 运行时和 NestJS 工具分组，npm 更新 PR 上限为 3。

分组仍可能遇到逐包解析失败。检查完整更新任务的失败列表与 PR 差异，必要时手动同步兼容版本和锁文件，保留严格 peer 检查。执行 `pnpm install --frozen-lockfile`、`pnpm audit` 和 `pnpm check:ci`，合入后复查下一轮完整更新和默认分支告警。

### glob 兼容覆盖

`workbox-build@7.4.1` 仍要求 glob ^11.0.1。[工作区配置](../pnpm-workspace.yaml)定向覆盖到 glob 14.0.8，锁文件解析 minimatch 11.0.10。跨主版本的匹配变化可能使 PWA 漏缓存资源。

升级 Workbox 时在隔离环境撤掉覆盖并重建锁文件。上游直接解析到修复版本（本轮为 glob ≥14.0.6、minimatch ≥11.0.8）且通过全量审计、冻结安装和 `pnpm check:ci` 后移除覆盖。用[浏览器缓存测试](../apps/web/e2e/manifest.pw.ts)核对入口、SQLite Worker 和 Wasm。
