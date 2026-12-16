# 工程维护记录

维护人 Liranius。2026-12-08 按 engineering-standards 1.0.0 将仓库治理和工作区基线从总览 v1.14、monorepo v1.15 复核至 v1.18。保留 React + Vite 与 NestJS，Vue 和 Nx 专项不适用，下次例行复查为 2027-03-02。此后每季度复查一次。遇到安全修复、运行时支持周期变化、依赖主版本升级或下表中的条件时提前复查，并在同一 PR 记录决定及验证结果。

## 本机交接笔记

2026-12-14 发现 Basic Memory 写入的 Codex 检查点带有用户名、主机名、本地路径和会话标识。Git 只忽略 `docs/knowledge/codex/smart-cooking/` 下的 `Codex checkpoint - *.md`，保留本机检索能力。项目决策、知识模板及其他文档仍参与版本管理和检查。用 `git check-ignore -v` 分别核对检查点和 `docs/knowledge/codex/decisions/browser-storage.md`，并运行 `pnpm format:check`。若检查点迁出工作树或不再写入本机元数据，复核后可移除此规则。

## 工具链对照

依据为 `ai-workflow-research/docs/全栈工程` 的 monorepo、前端通用、React 和 Vite 规范。建仓时选用 ESLint 9 和 Prettier。初次补齐基建时沿用了这项选型，缺少继续沿用的兼容性依据。现已迁移至 Oxc。

| 范围                    | 项目决定与执行状态                                                                                                                                                                                                                                                                                                                                                                           | 复查条件                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 必选的格式与 React Lint | Oxfmt 0.82.0、Oxlint 1.97.0、oxlint-tsgolint 7.0.2009。根级及包级 Lint 先构建共享包声明，再执行 Oxlint。Lefthook 和 CI 共用根配置。格式和错误阻断合并。`scripts/check-lint-rules.sh` 分别验证 TS 和 TSX 的悬空 Promise，并检查两条 React Hooks 规则、浏览器误用 Node 导入及全局变量。                                                                                                        | 更换工具或规则后重跑故障验收、`pnpm check:ci` 及 API 归档验收。                                       |
| 运行时、依赖与类型      | Node 24.21.0、fnm、pnpm workspace、冻结锁文件与独立 tsc。项目固定 pnpm 12.4.2，样板为 11.1.3。Oxc 类型感知引擎与产品编译器职责独立。当前组合为 React 19、Vite 8、Vitest 4 和 NestJS 12。API 使用 TypeScript 6.0.3，Web 和共享包沿用 5.9.3。根工具精确固定 Oxc 和 Lefthook，既有业务依赖允许兼容范围，由冻结锁文件确定安装结果。pnpm 保留 hoisted 布局，严格检查 peer，原生安装脚本按包许可。 | 运行时越界必须阻止安装、run 和 exec。升级编译器或框架时复验装饰器、模块解析、Wasm、PWA 构建及消费方。 |
| 多包与发布              | pnpm workspace + Turborepo 负责共享包构建顺序和缓存。Nx 是规范并列的候选。私有应用以 CI 归档部署，未启用面向库发布的 Changesets。                                                                                                                                                                                                                                                            | 任务图、缓存输入或对外发布方式变化。                                                                  |
| 本地 hook 与提交信息    | Lefthook 2.3.2 顺序检查暂存文件，Oxlint、Stylelint、Oxfmt 自动修复并重新暂存。暂存区 Oxlint 运行文件级规则。完整类型感知检查在 `pnpm lint` 和 CI 中执行。commitlint 21.3.0 使用 Conventional Commits 配置，关闭默认消息豁免。CI 用 PR base/head SHA 检查 rebase 保留的所有非 merge 提交。                                                                                                    | 修改 glob、修复顺序、消息规则或合并方式后，复验部分暂存、重命名、删除和 PR 中间违规提交。             |
| 平台门禁                | 选 GitHub Actions。单人维护，PR、严格的必需 `quality-gate`、已解决讨论、线性历史及 rebase 合并。审批人数为 0。                                                                                                                                                                                                                                                                               | 协作者或集成方式变化时复核规则、权限和审查人数。                                                      |
| 测试与浏览器            | Vitest 和 Chromium Playwright 阻断合并。SQLite、备份恢复、会话、菜谱、编排、错误反馈和生产 manifest 均有浏览器断言。WebKit 持久化专项独立运行。                                                                                                                                                                                                                                              | 扩大支持浏览器或调整 VFS、Service Worker、跨源隔离响应头时运行两个浏览器入口。                        |
| 依赖风险、秘密与 SAST   | GitHub 已启用 Dependabot 漏洞告警、Secret Scanning 和 Push Protection。每周一运行全量 `pnpm audit` 并保留 JSON 30 天。CI 用 `pnpm audit --audit-level high` 拦截生产和开发依赖中的高危与严重漏洞。CodeQL 分别扫描 JS/TS、Actions 和 Python，覆盖 PR、推送和每周复扫。每周创建版本更新 PR，自动安全更新关闭。                                                                                 | 维护者核查 GitHub Security 告警和审计产物。更新 Actions 时核对发布标签对应的完整 SHA。                |
| 其他按需能力            | 浏览器导入边界由 Oxlint 阻断。Stylelint 17.15.0 搭配 standard 40.0.0 检查 Web CSS，仅对 Tailwind 的 `@tailwind` 和 `@apply` 放宽相应 at-rule 校验。dependency-cruiser、Knip、体积和性能预算、axe、Sentry 及其 MCP 均未接入项目门禁。UI 回归由现有浏览器用例覆盖。                                                                                                                            | 出现跨包依赖违规、无用代码积累、有明确性能或可访问性目标、需要定位线上故障时，分别评估。              |
| 必选的项目知识          | 本地 Basic Memory 0.24.1、项目维护技能和来源复核已接入。根目录显式声明 js-yaml、Vitest 和 Node 类型，调度包单独声明测试使用的 Node 类型。部署和应用构建不依赖知识运行时。                                                                                                                                                                                                                    | 见[项目知识](project-knowledge.md)。升级运行时、换工作树或调整 MCP / hooks 后复验。                   |

## 仓库检查

`main` 和 `develop` 通过 PR 更新。合并前需与目标分支同步、解决审查讨论并通过 `quality-gate`，仅允许 rebase 合并。单人维护期间独立审批人数为 0。

以下时间按北京时间列出，实际启动时间以 GitHub Actions 记录为准。

- [Dependabot](../.github/dependabot.yml) 每周检查 npm 和 GitHub Actions 更新。Oxlint 与 oxlint-tsgolint 的补丁和次版本更新优先归入同一个 PR。主版本升级见[配套升级](#dependabot-配套升级)。
- 周一 09:17 运行[依赖审计](../.github/workflows/dependency-audit.yml)，保留报告 30 天。周三 10:37 [检查定时审计](../.github/workflows/check-audit-schedule.yml)是否已运行，缺少当周记录时检查失败。
- 周三 09:43 以及 PR 和目标分支推送时，[CodeQL](../.github/workflows/codeql.yml) 扫描 JavaScript/TypeScript、GitHub Actions 和 Python 发布接收程序。

## 验收清单

以下记录对应 2026-12-08 的验收。维护人为 Liranius。复验由上表的条件触发，PR 的实际结果以对应提交的 GitHub 检查为准。合入 `main` 后会自动发布。

| 能力                  | 采用状态与配置                                                  | 验证和结果                                                                                                                       | 适用范围与后续处理                                            |
| --------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 运行时、依赖与类型    | 必选，已配置。根清单、锁文件与各包 tsconfig                     | 冻结安装、`pnpm typecheck` 和 Node 版本拒绝与恢复检查通过                                                                        | 升级依赖时复查下方声明检查例外及 glob 覆盖                    |
| 多包与发布            | 已采用 Turbo、共享包构建和 API 归档                             | 四个包独立类型检查、共享类型破坏、单测和浏览器失败传播及恢复通过                                                                 | 归档安装、资源哈希和健康检查由 CI 复验                        |
| 格式与 React Lint     | 必选，已配置。见根 Oxc 和 Stylelint 配置                        | `pnpm format:check`、`pnpm lint` 和隔离故障测试通过                                                                              | 原始提示词、第三方技能的例外见下表                            |
| 本地 hook 与提交信息  | 必选，已配置。见 `lefthook.yml` 和 `commitlint.config.mjs`      | 部分暂存、重命名、删除、非法样式及非法消息拦截通过                                                                               | 每个新检出执行 `pnpm hooks:install`                           |
| 平台门禁              | 必选，已配置。见 `.github/workflows/ci.yml` 和规则集 `28574768` | [验收 PR](https://github.com/Liranius/smart-cooking/pull/8) 验证失效、缺失、取消、非法提交及恢复                                 | 变更门禁后按[远端记录](#远端质量门禁验收)复验                 |
| 测试与浏览器          | 已采用 Vitest、Playwright                                       | 本地 `pnpm check:ci` 和 `pnpm test:webkit` 通过                                                                                  | CI 使用 Chromium。Windows WebKit 单独验收，未覆盖 Safari 实机 |
| 依赖风险、秘密与 SAST | 已配置 GitHub 扫描与定时审计                                    | [主分支依赖审计](https://github.com/Liranius/smart-cooking/actions/runs/48062683279)通过，依赖、代码扫描和秘密扫描开放告警均为零 | 更新 PR 另行审查，安全自动更新开关保持关闭                    |
| 项目知识              | 必选，已配置。见 `.codex/` 和项目维护技能                       | 绑定、检索、原生 MCP 读回和桌面端启动注入通过，详见[复核记录](project-knowledge.md#复核记录)                                     | 新工作树重新绑定，钩子定义变化后逐项审阅                      |

## 已接受的例外

| 范围                                                                          | 原因和影响                                                                                                   | 复查与移除条件                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/tsconfig.node.json` 的 `skipLibCheck`                               | Playwright 等依赖的声明引用 DOM 类型。工具配置只载入 ES 和 Node 全局，以便识别脚本中误用的 `document`。      | 升级浏览器工具后，在 Web 目录执行 `pnpm exec tsc -p tsconfig.node.json --skipLibCheck false`。在保留 Node 环境边界的情况下通过即可删除。Web 页面、Web 单测和四个共享包的产品源码均启用声明检查。 |
| `packages/scheduler/tests/tight-dependency.test.ts` 的单行 `@ts-expect-error` | 该用例刻意构造缺少 `tight` 字段的旧数据，验证存量菜谱调度。生产类型要求此字段。                              | 修改持久化格式或结束对旧格式的支持时复查。运行 `pnpm --filter @smart-cooking/scheduler test` 和该包的类型检查。                                                                                  |
| Oxfmt 排除 `apps/api/src/modules/llm/prompts/*.md`                            | 提示词模板作为运行时输入，自动排版可改变发送给模型的文本。普通项目文档纳入格式检查，文档内代码示例保留原文。 | 修改提示词加载方式时复查。锁文件由 pnpm 生成，构建产物、依赖、个人配置等的完整排除范围见根 `.oxfmtrc.json`。                                                                                     |
| Oxfmt 排除 `.agents/skills/bm-*/**`                                           | 保留上游五个官方技能、图标和许可的原始内容。项目自有技能、知识脚本、测试、笔记和 schema 继续检查。           | 更新时对照[来源和许可](../THIRD_PARTY_NOTICES.md)逐文件校验。停止分发原文或上游内容可无差异格式化时移除，再运行 `pnpm format:check`。                                                            |

### Dependabot 配套升级

2026-12-08 复核发现，Dependabot 尝试单独安装 Oxlint 1.96.0 时，现有 oxlint-tsgolint 7.0.2002 低于所需的 7.0.2008。将两者同时升级至 1.96.0 和 7.0.2009，保持严格 peer 检查。每周先匹配这两个工具的补丁和次版本更新，再匹配常规更新。npm 版本更新 PR 上限由 2 调至 3，给独立的工具组留出容量。

分组控制 PR 范围。更新器仍可能逐个解析依赖。若再次发生不兼容，核对更新日志中的最低 peer 版本，同步更新两个精确版本和锁文件，执行冻结安装、类型感知 Lint、全量审计及 `pnpm check:ci`。合入后复查 GitHub 更新任务及默认分支告警。

[2026-12-11 的 npm 更新](https://github.com/Liranius/smart-cooking/actions/runs/48777267267)有 10 个包因 peer 约束未能更新。12 月 14 日成功的任务只重算了指定依赖。[Dependabot 配置](../.github/dependabot.yml)将主版本更新按 React、Vite、NestJS 运行时、NestJS 工具分组。保留每周更新、3 个 npm PR 的上限和严格 peer 检查。补丁、次版本和未分组的主版本仍按原策略处理。

下次完整更新时核对任务日志中的失败列表及实际 PR 差异。若分组内仍无法逐包解析，按[试装结果](#主版本迁移试装)手动准备成套升级，保持严格 peer 检查。仅重算已有 PR 不能验证整轮更新。

### 定时审计记录

2026-12-14 晚核对时，[每周审计](../.github/workflows/dependency-audit.yml)已启用，当周尚无定时运行记录。[上周的定时任务](https://github.com/Liranius/smart-cooking/actions/runs/47794430519)比计划时间晚约 8 小时 36 分钟启动。[12 月 8 日的成功运行](https://github.com/Liranius/smart-cooking/actions/runs/48062683279)由手动触发。GitHub 提示[高负载时可能延迟或丢弃定时事件](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)，本次原因尚未确定。

[Check audit schedule](../.github/workflows/check-audit-schedule.yml) 在北京时间周三 10:37 查询自周一 UTC 零点以来的 `schedule` 记录，仅需 Actions 读取权限。缺记录时检查失败，手动运行不能抵消缺失。已触发但失败的任务由原工作流报告。接口查询失败时先检查 API 可用性及权限。检查本身也依赖 GitHub 调度，正式启用后需核对首轮运行。

### glob 兼容覆盖

原有两条构建工具覆盖。NestJS CLI 11.0.24 固定使用 glob 13.0.6，升级至 12.0.15 后已不再直接依赖 glob，移除了仅匹配旧版本的覆盖。新版 CLI 直接使用 minimatch 11.0.9。

`workbox-build@7.4.1` 仍要求 glob ^11.0.1，`pnpm-workspace.yaml` 保留这一条定向覆盖，锁文件解析为 glob 14.0.8 和 minimatch 11.0.10。跨主版本的匹配变化可能导致 PWA 漏缓存资源。

升级 Workbox 时，Liranius 在隔离环境撤掉该覆盖并重建锁文件。确认上游能直接解析到已修复版本（本轮为 glob ≥14.0.6、minimatch ≥11.0.8），通过全量审计、冻结安装和 `pnpm check:ci` 后移除该条。用 `apps/web/e2e/manifest.pw.ts` 检查浏览器缓存中的入口、SQLite Worker 和 Wasm。

### 共享契约与导航

菜谱契约升级到 Zod 4。共享包的 TS 配置纳入 DOM 标准声明，以解析 Zod 声明中的 `URL` 类型。升级 Zod 或 TypeScript 时复核该类型依赖。React Router 7 的导航返回值已在调用处处理。

## 2026-12-14 依赖复核

以 `9b4cbfb` 为基线，在独立工作树逐组验证，再验证三组升级组合后的结果。三组更新均沿用 Node 24.21.0、pnpm 12.4.2 和严格 peer 检查。

| 更新                                                                                                                                                                     | 兼容性与验证                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#12](https://github.com/Liranius/smart-cooking/pull/12) · Oxlint 1.96.0 → 1.97.0                                                                                        | 现有 oxlint-tsgolint 7.0.2009 满足最低要求 7.0.2008。类型感知 Lint 和 `scripts/check-lint-rules.sh` 通过。                                                  |
| [#13](https://github.com/Liranius/smart-cooking/pull/13) · Lefthook 2.3.1 → 2.3.2、Oxfmt 0.81.0 → 0.82.0、React Query 5.108.5 → 5.108.7、React Hook Form 7.92.0 → 7.93.0 | 格式检查和 `scripts/check-git-hooks.sh` 通过。烹饪与登录用例覆盖断网排程、跨日复制和恢复联网后的身份验证。                                                  |
| [#14](https://github.com/Liranius/smart-cooking/pull/14) · vite-plugin-pwa 1.3.0 → 2.0.0                                                                                 | 插件最低要求为 Node 20.19.0。Vite 7.3.8 与 Workbox 7.4.1 保持不变，沿用现有 glob 覆盖。单独升级插件后，Web 构建的 16 个文件与基线逐个比对，SHA-256 均一致。 |

合入 #12 后，#13 在根 `package.json` 出现相邻行冲突。保留 Oxlint 1.97.0 和 #13 的四个目标版本，锁文件由 Git 自动合并。

组合验证中，`pnpm install --frozen-lockfile`、`pnpm check:ci` 和 `pnpm test:webkit` 均通过，覆盖 57 项单元及工程测试、26 项 Chromium 用例和 2 项 WebKit 持久化用例。

### [#17](https://github.com/Liranius/smart-cooking/pull/17) · OpenAI SDK 与 Playwright

OpenAI SDK 从 7.71.0 升至 7.72.0。[适配器测试](../apps/api/src/modules/llm/providers/openai-compatible.spec.ts)通过模拟 HTTP 响应，验证了 OpenAI 和 DeepSeek 的请求与 JSON 响应、401 不重试和发出请求前取消。未调用外部模型。

Playwright 从 1.65.2 升至 1.66.0 后，配套的 Chromium 160 在[互斥设备排程](../apps/web/e2e/cooking.pw.ts)和 [OPFS 恢复](../apps/web/e2e/storage.pw.ts)用例中超时。保留新版 Playwright、换回旧版 Chromium 后，两项均通过。两个用例现均在首次导航前注册请求拦截，超时设置不变。存储用例仅放行首次访问，刷新时移除跨源隔离响应头，确认写入被阻止，恢复隔离后再验证原数据可读。

修复后，两项用例在 Chromium 160 上各连续通过 3 次。本地 `pnpm check:ci` 和 `pnpm test:webkit` 通过，覆盖 57 项单元及工程测试、26 项 Chromium 用例和 2 项 WebKit 持久化用例。

按[已接受的例外](#已接受的例外)复核 Web 工具配置。关闭 `skipLibCheck` 时，升级前后均有 153 条类型错误，其中 131 条来自 Playwright 声明缺少 DOM 类型。保留现有例外和移除条件。

### 主版本迁移试装

以 `9a47eee` 为基线，在独立工作树分批试装。各批次从原锁文件开始，使用 Node 24.21.0、pnpm 12.4.2 和严格 peer 检查。以下通过的组合均重新执行了冻结安装和 `pnpm check:ci`，前端两组另通过 `pnpm test:webkit`。试装期间未改动主工作区的依赖和锁文件。

- **React**。React 和 React DOM 19.3.1 搭配 `@types/react` 19.3.3、`@types/react-dom` 19.3.0 时，旧版 lucide-react 0.468.0 的声明仍引用 `ReactSVG`，类型检查报 TS2305。加入 lucide-react 1.89.0 后通过。
- **Vite**。Vite 8.4.2 与 `@vitejs/plugin-react` 6.3.1 通过。试装 8.4.3 时 pnpm 自动添加了发布时间例外，已撤销。试装时原生配置加载器的兼容性警告涉及 [Web 配置](../apps/web/vite.config.ts)的 `__dirname` 和[调度包 Vitest 配置](../packages/scheduler/vitest.config.mts)的模块格式。
- **NestJS 运行时**。核心、平台和测试包 12.6.3 配套 config 12.1.1、JWT 12.0.5、Passport 12.0.2 和 Swagger 12.1.3。config 改用 Standard Schema，原 Joi 17 和[启动配置](../apps/api/src/app.module.ts)的 `validationOptions` 分别报 TS2741 和 TS2353。试装 Joi 18.3.2 并移除该行后通过。config 12.1.1 对 Joi 默认保留 `allowUnknown: true` 和 `abortEarly: false`，正式升级后的环境验证见[累积验证](#正式升级与累积验证)。
- **NestJS 工具**。CLI 12.0.15 和 schematics 12.0.17 一起安装时，后者要求 TypeScript 6。仅在 API 将编译器从 5.9.3 调整为 6.0.3 后通过，与上述运行时合并试装也通过。自动分组不会替换 API 的编译器或修改启动代码。正式升级时一并复核了 [glob 覆盖](#glob-兼容覆盖)与 Linux 发布包。

### 回归测试与维护检查

将[烹饪测试](../apps/web/e2e/cooking.pw.ts)中其余 7 个用例的请求拦截移至首次导航前，复用普通菜谱响应，保留一次性错误响应和断网调用次数断言。原版本依赖下，12 项烹饪用例在 Chromium 连续运行 3 轮，36 次均通过。维护分支的冻结安装、`pnpm check:ci` 和 `pnpm test:webkit` 均通过，覆盖 57 项单元及工程测试、26 项 Chromium 用例和 2 项 WebKit 用例。

对照 68 个直接依赖名检查主版本分组和补丁、次版本归属。两份 GitHub 配置通过 SchemaStore 校验。用 12 月 7 日及 14 日的记录验证定时事件过滤，另用模拟响应验证有记录、缺记录及 API 失败三种退出状态。

旧工具的本机配置、试验产物和备份已移至工作区外的本机归档。保留 Git 忽略规则，防止恢复个人配置时误提交。归档不参与构建和发布。

### 正式升级与累积验证

各批次基于上一批的提交，保留严格 peer 检查和原有的类型检查范围。

- React 和 React DOM 升至 19.3.1，类型声明分别为 19.3.3 和 19.3.0。lucide-react 在 `^1.89.0` 范围内锁定 1.91.0，消除旧声明对 `ReactSVG` 的依赖。冻结安装、`pnpm check:ci` 和 `pnpm test:webkit` 通过。另用 Chromium 核对登录页、桌面侧栏以及 390 像素宽的移动导航，图标均可见且有实际绘制内容。
- Vite 升至 8.4.2，React 插件升至 6.3.1。Web 用 `import.meta.dirname` 解析源码路径，调度包的 Vitest 配置改用 `.mts` 明确 ESM 格式。保留调度包对外的原模块格式，同步调整 TypeScript 和 Oxlint 的配置匹配范围。两份配置均通过 Vite 原生加载验证。冻结安装、`scripts/check-lint-rules.sh`、`pnpm check:ci`、`pnpm test:e2e` 和 `pnpm test:webkit` 通过，PWA 预缓存仍包含入口、SQLite Worker 和 Wasm。Web 工具配置关闭 `skipLibCheck` 后仍有 153 条声明错误，保留原例外。
- NestJS 核心、Express 平台及测试包升至 12.6.3，CLI 升至 12.0.15，schematics 升至 12.0.17。仅 API 切换到 TypeScript 6.0.3。`@nestjs/config` 12.1.1 搭配 Joi 18.3.2，移除旧的 `validationOptions`。[配置回归测试](../apps/api/src/config/env.schema.spec.ts)通过实际 Nest 适配器验证额外变量、端口转换、默认值和多项错误汇总，测试忽略本机环境文件。

三个升级批次合并验证时，重新执行 `pnpm install --frozen-lockfile`，禁用 Turbo 缓存运行 `pnpm check:ci` 和 `pnpm test:webkit`。格式、Lint、类型检查和构建通过，59 项单元及工程测试、26 项 Chromium 用例和 2 项 WebKit 持久化用例全部通过。

在 WSL Ubuntu 临时目录用 Node 24.21.0 和 pnpm 12.4.2 按锁文件从源码构建 API。运行 `package-api.sh` 后解压归档，比对 4 份提示词的 SHA-256，均与源文件一致。`prepare-api.sh` 完成生产依赖冻结安装，`check-api.mjs` 启动发布入口并验证 `/health` 返回 HTTP 200 和 `ok`。

## 2026-12-08 复核

在 [PR #4](https://github.com/Liranius/smart-cooking/pull/4) 中将 OpenAI SDK 从 6.49.0 升至 7.71.0。[v7 的最低要求](https://github.com/openai/openai-node/releases/tag/v7.0.0)为 Node 22，项目的 Node 24.21.0 满足要求。OpenAI 和 DeepSeek 适配器共用该 SDK。对两个版本分别核对了请求与 JSON 响应、401 错误和发出请求前取消的行为，未发现需要调整的调用。新增[适配器回归测试](../apps/api/src/modules/llm/providers/openai-compatible.spec.ts)，仅模拟网络响应，未使用真实密钥或调用外部模型。升级 SDK 主版本或更换请求接口时复验。

在 [PR #7](https://github.com/Liranius/smart-cooking/pull/7) 中复核 12 项常规依赖更新。Argon2 从 0.41.1 升至 0.45.2 后，原有登录测试哈希仍能验证正确密码，错误密码与错误用户名均被拒绝。Playwright 1.65.2 在 Web 工具配置中关闭 `skipLibCheck` 后，其声明仍因缺少 DOM 类型报 TS2304。保留原有例外及移除条件。

- 在 `develop` 的 `769505e` 工作区接入项目知识、补齐调度包的 Node 类型依赖。今日烹饪页面按共享契约转换步骤与依赖 ID，撤销五处 `no-explicit-any` 抑制。保存后重新载入菜谱、紧邻步骤和多菜同名步骤 ID 均纳入浏览器回归。
- SQLite Worker 优先沿用 OPFS 文件或 SAH 池。旧版打开失败可能留下零字节主文件，仅在没有恢复日志和已有池时允许改用快照。不会删除原文件。锁冲突、权限错误、数据库损坏时拒绝写入，页面提供重新加载入口。
- Windows Playwright WebKit 的持久化配置可打开 OPFS 目录，但 Worker 使用同步访问句柄报 `NotSupportedError`，探测异步写入也未能读回字节。无可用同步句柄时，SQLite 以完整快照存入 IndexedDB。已建快照继续沿用，SAH 池与快照各自只允许一个页面持有。每次变更在副本上执行，事务完成后才替换当前连接。写入成本随数据库大小增加。
- Vite 开发和预览服务器在处理缓存验证前设置 COOP 和 COEP，避免 WebKit 在 304 响应后阻止 Worker 加载。用 `pnpm test:webkit` 验证刷新、浏览器重启、零字节旧文件、并发与损坏保护。Windows WebKit 的非持久化上下文可能拒绝打开 OPFS 目录。尚未验证 macOS WebKit 和 Safari 实机。
- GitHub 规则集 `28574768` 同时匹配 main 和 develop，严格要求 GitHub Actions 的 `quality-gate`，只允许 rebase，需解决审查讨论，绕过名单为空。[安全修复 PR #5](https://github.com/Liranius/smart-cooking/pull/5) 通过 CI、质量门禁和 CodeQL 后，使用 rebase 合入 main 的 `af4eb64`。[主分支检查](https://github.com/Liranius/smart-cooking/actions/runs/48047068757)、[全量审计](https://github.com/Liranius/smart-cooking/actions/runs/48047177333)和[生产发布](https://github.com/Liranius/smart-cooking/actions/runs/48047382080)通过。GitHub 开放依赖告警从 92 条降为 0。登录页、入口脚本和健康接口均返回 HTTP 200。此 PR 仅发布安全修复及相关配置，未包含本地存储和知识管理改动。
- 合入后 4 个 Dependabot 更新任务均成功。[npm 更新任务](https://github.com/Liranius/smart-cooking/actions/runs/48047084778)自动关闭旧 PR #3 并创建 [PR #7](https://github.com/Liranius/smart-cooking/pull/7)，新的 [CI 和质量门禁](https://github.com/Liranius/smart-cooking/actions/runs/48047756232)均通过。
- [定时依赖审计](https://github.com/Liranius/smart-cooking/actions/runs/47794430519)在升级前失败。本地复现 4 项严重、35 项高危、32 项中危和 10 项低危告警，其中生产依赖有 4 项中危。升级 Vitest、Vite、PWA 插件、Turborepo 及 Nest 工具链，刷新受影响的传递依赖后，`pnpm audit --json` 和 `pnpm audit --prod --json` 各级均为 0。未忽略任何告警。
- Nest 11 使用 Express 5，移除原 Nest 10 组合的 6 条生产依赖覆盖。禁止执行 Swagger UI 引入的 Scarf 安装统计脚本。API 和调度包测试已通过完整声明检查，删除两处 `skipLibCheck` 例外。Web 工具配置移除此选项时，Playwright 仍因缺少 DOM 类型报 TS2304，保留上表记录。
- 在 `26bd7e7` 上无缓存运行 `pnpm check:ci`，54 项 Vitest 用例、生产构建和 15 项 Chromium 用例全部通过。独立 `pnpm test:e2e` 复跑 15 项通过，`pnpm test:webkit` 两项通过。烹饪页在数据库写入后才开放下一步或提示完成，避免刷新后历史时长为零。测试覆盖登录失败、会话 Cookie 的路径和 HttpOnly 属性、登出、PWA 预缓存和浏览器数据库，在模型网关边界模拟菜谱响应。隔离 Git 仓库中通过冻结安装、锁文件失配拒绝、Node 24.20.0 拒绝与 24.21.0 恢复、Lint 故障注入、Git 钩子和 Nginx 配置回滚检查。API 归档的提示词哈希、生产安装与健康检查通过。WSL Ubuntu 中的模拟发布切换和故障回滚通过。
- 干净安装后，Web、API、调度、菜谱契约四个子包的独立类型检查均曾因共享包声明缺失报 TS2307。`scripts/build-dependencies.mjs` 对直接调用补齐上游构建，根 Turbo 任务沿用 `^build`。隔离仓库中逐个清空生成物后复验通过。子包单测失败、共享类型破坏、浏览器断言失败均能中止对应命令，修正后复跑通过。使用 PR 同款 commitlint 命令验证了中间非法提交会被拒绝。[历史失败的 PR 检查](https://github.com/Liranius/smart-cooking/actions/runs/47329763495)显示，依赖审计失败后，`ci` 和 `quality-gate` 均失败。
- `pnpm test:knowledge` 在 Windows 上创建临时仓库并多次启动 Git 与 Node。跨提交复核用例两次耗时约 6 秒，超过 Vitest 默认的 5 秒。去掉无用的 Git 查询，并仅为该命令设置每条用例 15 秒的时限。应用测试时限和所有断言不变。用 `pnpm test:knowledge` 和 `pnpm check:ci` 复验，待减少子进程后实测能稳定在 5 秒内再移除此参数。

### 合入结果与故障样本

[PR #9](https://github.com/Liranius/smart-cooking/pull/9)、[PR #6](https://github.com/Liranius/smart-cooking/pull/6)、[PR #7](https://github.com/Liranius/smart-cooking/pull/7) 和 [PR #4](https://github.com/Liranius/smart-cooking/pull/4) 依次合入，主分支到达 `26bd7e7`。[CI 和质量门禁](https://github.com/Liranius/smart-cooking/actions/runs/48062611734)、[CodeQL](https://github.com/Liranius/smart-cooking/actions/runs/48062612112)、[依赖审计](https://github.com/Liranius/smart-cooking/actions/runs/48062683279)及[生产发布](https://github.com/Liranius/smart-cooking/actions/runs/48063031361)通过。登录页与发布产物一致，健康检查通过。全量 1,013 个依赖和生产范围 220 个依赖均未发现已知漏洞，GitHub 依赖、代码和密钥扫描开放告警均为零。

本轮在该基线上新增一项知识基点回归。无缓存运行 `pnpm test`，调度 18 项、Web 2 项、API 12 项、知识工具 23 项，共 55 项通过。完整工程与安全检查以本轮 PR 的最新提交为准。

在冻结安装的隔离副本中运行 `bash scripts/check-lint-rules.sh`。普通 `.ts` 文件中未处理的 Promise 必须单独触发一次 `no-floating-promises`，返回该 Promise 后必须通过。仅在样本中对普通 TS 显式关闭该规则，脚本以 1 退出。恢复配置后，普通 TS 和原有 TSX 样本均通过验收，脚本以 0 退出并清理样本。修改浏览器文件匹配范围或升级 Oxlint 时复验。

### 远端质量门禁验收

2026-12-08 在 [PR #8](https://github.com/Liranius/smart-cooking/pull/8) 中验证规则集 `28574768`。目标为 `main` 的 `af4eb64`。PR 已移出草稿，未启用自动合并。各轮均核对当前提交、GitHub Actions 作业和 GitHub 的合并状态。未修改受保护分支或规则集。

- 分支落后一个提交时，[CI 和门禁均成功](https://github.com/Liranius/smart-cooking/actions/runs/48050396194)，GitHub 仍返回 `BEHIND`。同步基线后，提交 `72cefe6` 使用 `[skip ci]` 跳过工作流，缺少当前提交的必需检查，状态为 `BLOCKED`。
- 仅在验收分支给上游作业设置跳过条件，保留门禁原文。[上游跳过](https://github.com/Liranius/smart-cooking/actions/runs/48050866929)和恢复原工作流后的[运行中取消](https://github.com/Liranius/smart-cooking/actions/runs/48050956881)均令 `quality-gate` 失败，状态为 `BLOCKED`。
- [逐提交检查](https://github.com/Liranius/smart-cooking/actions/runs/48051087975)在末条提交 `9520fd7` 合法时仍指出 `f22aeaf` 缺少类型和主题，`ci` 和 `quality-gate` 均失败，状态为 `BLOCKED`。
- 保持文件树一致，用当前基线上的规范提交 `17f0eb4` 替换故障历史。[恢复运行](https://github.com/Liranius/smart-cooking/actions/runs/48051290873)的 `ci` 和 `quality-gate` 均成功，状态转为 `CLEAN`。确认放行后关闭 PR，删除专用远端分支。未调用合并接口，`main` 仍为 `af4eb64`。

### setup-node 7.2.0 升级后的门禁复验

2026-12-08 在 [PR #10](https://github.com/Liranius/smart-cooking/pull/10) 复验 [PR #6](https://github.com/Liranius/smart-cooking/pull/6) 更新后的工作流。目标为 `main` 的 `26bd7e7`。规则集 `28574768` 仍严格要求 GitHub Actions 提供 `quality-gate`，绕过名单为空。验收时已移出草稿并关闭自动合并，逐轮按当前提交核对作业、必需检查和 GitHub 合并状态。

- [落后基线](https://github.com/Liranius/smart-cooking/actions/runs/48065403069)的 `4f9cc6d` 两个作业均成功，合并状态仍为 `BEHIND`。同步基线后，`ad3e4ae` 用 `[skip ci]` 跳过工作流，当前提交没有检查结果，状态为 `BLOCKED`。
- 只在临时分支跳过上游作业，随后恢复原工作流并取消运行中的 CI。[跳过](https://github.com/Liranius/smart-cooking/actions/runs/48065953673)和[取消](https://github.com/Liranius/smart-cooking/actions/runs/48066064185)均使 `quality-gate` 失败，状态为 `BLOCKED`。
- 末条提交 `3d926cc` 合规，[逐提交校验](https://github.com/Liranius/smart-cooking/actions/runs/48066186817)仍检出前一条 `9f58d81` 缺少类型和主题。`ci` 和 `quality-gate` 均失败，状态为 `BLOCKED`。
- 保持文件树相同，以合规历史替换验收分支的故障提交。[恢复轮](https://github.com/Liranius/smart-cooking/actions/runs/48066408610)的 `4a04df2` 两个作业均成功，状态恢复为 `CLEAN`。已关闭 PR 并删除临时分支，未合并，未修改规则集和受保护分支。

## 工具链与门禁复验

- 升级 Node、pnpm 或原生依赖时，核对 `.node-version`、根 `package.json`、服务器初始化脚本和安装脚本许可。执行冻结安装、`bash scripts/check-node-range.sh <不兼容版本的 Node 可执行文件所在目录>` 和 `pnpm check:ci`。CI 还会在独立目录解包、安装生产依赖并通过发布入口请求 `/health`。
- 变更 GitHub Actions 时核实上游发布与完整提交 SHA。更新工作流或分支规则后，在验收 PR 检查真实失败、跳过、取消和修复四种结果。核对必需检查来源、合并方式和管理员绕过名单。首次验收见 [PR #1](https://github.com/Liranius/smart-cooking/pull/1)。
- `bash scripts/check-git-hooks.sh` 在独立 Git 仓库验证部分暂存、自动修复、文件名含空格、重命名、删除及非法 CSS 和提交信息。需要复跑安全工作流时从 GitHub Actions 手动运行 `Dependency audit` 或 `CodeQL`。定时工作流使用默认分支。
