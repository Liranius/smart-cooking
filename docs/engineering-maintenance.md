# 工程维护记录

维护人 Liranius。工程基线来自 `ai-workflow-research/docs/全栈工程` 总览 v1.14 和 monorepo 工程规范 v1.15。2026-12-02 已复查，下次例行复查为 2027-03-02。此后每季度复查一次。遇到安全修复、运行时支持周期变化、依赖主版本升级或下表中的条件时提前复查，并在同一 PR 记录决定及验证结果。

## 工具链对照

依据为 `ai-workflow-research/docs/全栈工程` 的 monorepo、前端通用、React 和 Vite 规范。建仓蓝图采用 ESLint 9 和 Prettier。初次补齐基建时沿用了这项选型，缺少继续沿用的兼容性依据。现已迁移至 Oxc。

| 范围                    | 项目决定与执行状态                                                                                                                                                                                                                                                                                                                                      | 复查条件                                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 必选的格式与 React Lint | Oxfmt 0.68.0、Oxlint 1.96.0、oxlint-tsgolint 7.0.2009。根级及包级 Lint 先构建共享包声明，再执行 Oxlint。Lefthook、CI 和 Claude 编辑后格式化入口共用根配置。格式和错误阻断合并。`scripts/check-lint-rules.sh` 验证两条 Hooks 规则、悬空 Promise、浏览器误用 Node 导入及全局变量。                                                                        | 更换工具或规则后重跑故障验收、`pnpm check:ci` 及 API 归档验收。                                       |
| 运行时、依赖与类型      | Node 24.21.0、fnm、pnpm workspace、冻结锁文件与独立 tsc。项目固定 pnpm 12.4.2，样板为 11.1.3。Oxc 类型感知引擎与产品编译器职责独立。当前组合为 React 18、Vite 7、Vitest 4、TypeScript 5.9 和 Nest 11。根工具精确固定 Oxc 和 Lefthook，既有业务依赖允许兼容范围，由冻结锁文件确定安装结果。pnpm 保留 hoisted 布局，严格检查 peer，原生安装脚本按包许可。 | 运行时越界必须阻止安装、run 和 exec。升级编译器或框架时复验装饰器、模块解析、Wasm、PWA 构建及消费方。 |
| 多包与发布              | pnpm workspace + Turborepo 负责共享包构建顺序和缓存。Nx 是规范并列的候选。私有应用以 CI 归档部署，未启用面向库发布的 Changesets。                                                                                                                                                                                                                       | 任务图、缓存输入或对外发布方式变化。                                                                  |
| 本地 hook 与提交信息    | Lefthook 顺序检查暂存文件，Oxlint、Stylelint、Oxfmt 自动修复并重新暂存。暂存区 Oxlint 运行文件级规则。完整类型感知检查在 `pnpm lint` 和 CI 中执行。commitlint 21.2.2 使用 Conventional Commits 配置，关闭默认消息豁免。CI 用 PR base/head SHA 检查 rebase 保留的所有非 merge 提交。                                                                     | 修改 glob、修复顺序、消息规则或合并方式后，复验部分暂存、重命名、删除和 PR 中间违规提交。             |
| 平台门禁                | 选 GitHub Actions。单人维护，PR、严格的必需 `quality-gate`、已解决讨论、线性历史及 rebase 合并。审批人数为 0。                                                                                                                                                                                                                                          | 协作者或集成方式变化时复核规则、权限和审查人数。                                                      |
| 测试与浏览器            | Vitest 和 Chromium Playwright 阻断合并。支持验收覆盖 Chromium 上的 SQLite OPFS、备份恢复、登录和生产 manifest。蓝图中的 Safari 兼容目标尚无 WebKit 或实机验收。                                                                                                                                                                                         | 扩大支持浏览器或调整 SQLite VFS、Service Worker、跨源隔离响应头。                                     |
| 依赖风险、秘密与 SAST   | GitHub 已启用 Dependabot 漏洞告警、Secret Scanning 和 Push Protection。每周一运行全量 `pnpm audit` 并保留 JSON 30 天。CI 用 `pnpm audit --audit-level high` 拦截生产和开发依赖中的高危与严重漏洞。CodeQL 分别扫描 JS/TS、Actions 和 Python，覆盖 PR、推送和每周复扫。每周创建版本更新 PR，自动安全更新关闭。                                            | 维护者核查 GitHub Security 告警和审计产物。更新 Actions 时核对发布标签对应的完整 SHA。                |
| 其他按需能力            | 浏览器导入边界由 Oxlint 阻断。Stylelint 17.15.0 搭配 standard 40.0.0 检查 Web CSS，仅对 Tailwind 的 `@tailwind` 和 `@apply` 放宽相应 at-rule 校验。dependency-cruiser、Knip、体积和性能预算、axe、Sentry 及其 MCP 均未接入项目门禁。UI 回归由现有浏览器用例覆盖。                                                                                       | 出现跨包依赖违规、无用代码积累、有明确性能或可访问性目标、需要定位线上故障时，分别评估。              |
| AI 与知识管理           | 项目保留 AGENTS、Claude 约定与设计文档。AI 审查按任务使用；专用 CI reviewer、Basic Memory、界面设计 skill 和会话用量统计均未作为项目必需步骤。                                                                                                                                                                                                          | 出现重复审查、设计知识或跨会话检索需求时评估。                                                        |

## 已接受的例外

| 范围                                                                          | 原因和影响                                                                                                   | 复查与移除条件                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/tsconfig.node.json` 的 `skipLibCheck`                               | Playwright 等依赖的声明引用 DOM 类型。工具配置只载入 ES 和 Node 全局，以便识别脚本中误用的 `document`。      | 升级浏览器工具后，在 Web 目录执行 `pnpm exec tsc -p tsconfig.node.json --skipLibCheck false`。在保留 Node 环境边界的情况下通过即可删除。Web 页面、Web 单测和四个共享包的产品源码均启用声明检查。 |
| `apps/web/src/pages/Today.tsx` 的单行 `no-explicit-any` 抑制                  | 今日菜谱页面在生成、载入、保存和编排之间转换步骤及其依赖 ID。旧代码在这些转换处放宽了形状检查。              | 调整草稿、生成结果或步骤契约时补齐对应输入类型，逐行撤销，并验证旧菜谱载入、保存和编排。                                                                                                         |
| `packages/scheduler/tests/tight-dependency.test.ts` 的单行 `@ts-expect-error` | 该用例刻意构造缺少 `tight` 字段的旧数据，验证存量菜谱调度。生产类型要求此字段。                              | 修改持久化格式或结束对旧格式的支持时复查。运行 `pnpm --filter @smart-cooking/scheduler test` 和该包的类型检查。                                                                                  |
| Oxfmt 排除 `apps/api/src/modules/llm/prompts/*.md`                            | 提示词模板作为运行时输入，自动排版可改变发送给模型的文本。普通项目文档纳入格式检查，文档内代码示例保留原文。 | 修改提示词加载方式时复查。锁文件由 pnpm 生成，构建产物、依赖、个人配置等的完整排除范围见根 `.oxfmtrc.json`。                                                                                     |

### Dependabot 配套升级

2026-12-08 复核发现，Dependabot 尝试单独安装 Oxlint 1.96.0 时，现有 oxlint-tsgolint 7.0.2002 低于所需的 7.0.2008。将两者同时升级至 1.96.0 和 7.0.2009，保持严格 peer 检查。每周先匹配这两个工具的补丁和次版本更新，再匹配常规更新。npm 版本更新 PR 上限由 2 调至 3，给独立的工具组留出容量。

分组控制 PR 范围。更新器仍可能逐个解析依赖。若再次发生不兼容，核对更新日志中的最低 peer 版本，同步更新两个精确版本和锁文件，执行冻结安装、类型感知 Lint、全量审计及 `pnpm check:ci`。合入后复查 GitHub 更新任务及默认分支告警。

### glob 兼容覆盖

`@nestjs/cli@11.0.24` 固定使用 glob 13.0.6，`workbox-build@7.4.1` 要求 glob ^11.0.1。两条链上的 glob 和 minimatch 共触发 5 项中危告警。`pnpm-workspace.yaml` 只为这两个版本的直接依赖指定 glob 14.0.8，锁文件解析到 minimatch 11.0.10。覆盖仅影响构建工具，跨主版本的文件匹配变化可能导致 API 漏拷提示词或 PWA 漏缓存资源。

升级任一父包时，Liranius 单独撤掉对应覆盖并重建锁文件。确认上游能直接解析到已修复版本（本轮为 glob ≥14.0.6、minimatch ≥11.0.8），通过全量审计、冻结安装和 `pnpm check:ci` 后移除该条。验收时逐一比较 API 发布包内 4 份提示词与源文件的哈希，启动发布包请求 `/health`，并用 `apps/web/e2e/manifest.pw.ts` 检查浏览器缓存中的入口、SQLite Worker 和 Wasm。

### 共享契约与导航

菜谱契约升级到 Zod 4。共享包的 TS 配置纳入 DOM 标准声明，以解析 Zod 声明中的 `URL` 类型。升级 Zod 或 TypeScript 时复核该类型依赖。React Router 7 的导航返回值已在调用处处理。

## 工具链与门禁复验

- 升级 Node、pnpm 或原生依赖时，核对 `.node-version`、根 `package.json`、服务器初始化脚本和安装脚本许可。执行冻结安装、`bash scripts/check-node-range.sh <不兼容版本的 Node 可执行文件所在目录>` 和 `pnpm check:ci`。CI 还会在独立目录解包、安装生产依赖并通过发布入口请求 `/health`。
- 变更 GitHub Actions 时核实上游发布与完整提交 SHA。更新工作流或分支规则后，在验收 PR 检查真实失败、跳过、取消和修复四种结果。核对必需检查来源、合并方式和管理员绕过名单。首次验收见 [PR #1](https://github.com/Liranius/smart-cooking/pull/1)。
- `bash scripts/check-git-hooks.sh` 在独立 Git 仓库验证部分暂存、自动修复、文件名含空格、重命名、删除及非法 CSS 和提交信息。需要复跑安全工作流时从 GitHub Actions 手动运行 `Dependency audit` 或 `CodeQL`。定时工作流使用默认分支。
