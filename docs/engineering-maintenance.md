# 工程维护记录

维护人 Liranius。工程基线来自 `ai-workflow-research/docs/全栈工程` v1.14。2026-12-02 已复查，下次例行复查为 2027-03-02。此后每季度复查一次。遇到安全修复、运行时支持周期变化、依赖主版本升级或下表中的条件时提前复查，并在同一 PR 记录决定及验证结果。

## 已接受的例外

| 范围                                                                          | 原因和影响                                                                                                                                   | 复查与移除条件                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/api/tsconfig.json` 的 `skipLibCheck`                                    | API 单测引入的 Vite 5 声明引用浏览器 `Worker`，在 Node 环境产生 TS2304。Node20 模块模式仍按包声明输出 CommonJS；独立生产构建已开启声明检查。 | 升级 Vitest、Vite 或调整 Nest 模块解析时，在 API 目录执行 `pnpm exec tsc --noEmit --skipLibCheck false`。通过后删除该选项，并复验 API 构建与发布包。                                             |
| `apps/web/tsconfig.node.json` 的 `skipLibCheck`                               | Playwright 等依赖的声明引用 DOM 类型。工具配置只载入 ES 和 Node 全局，以便识别脚本中误用的 `document`。                                      | 升级浏览器工具后，在 Web 目录执行 `pnpm exec tsc -p tsconfig.node.json --skipLibCheck false`。在保留 Node 环境边界的情况下通过即可删除。Web 页面、Web 单测和四个共享包的产品源码均启用声明检查。 |
| `apps/web/src/pages/Today.tsx` 的单行 `no-explicit-any` 抑制                  | 今日菜谱页面在生成、载入、保存和编排之间转换步骤及其依赖 ID。旧代码在这些转换处放宽了形状检查。                                              | 调整草稿、生成结果或步骤契约时补齐对应输入类型，逐行撤销，并验证旧菜谱载入、保存和编排。                                                                                                         |
| `packages/scheduler/tests/tight-dependency.test.ts` 的单行 `@ts-expect-error` | 该用例刻意构造缺少 `tight` 字段的旧数据，验证存量菜谱调度。生产类型要求此字段。                                                              | 修改持久化格式或结束对旧格式的支持时复查。运行 `pnpm --filter @smart-cooking/scheduler test` 和该包的类型检查。                                                                                  |
| Oxfmt 排除 `apps/api/src/modules/llm/prompts/*.md`                            | 提示词模板作为运行时输入，自动排版可改变发送给模型的文本。普通项目文档纳入格式检查，文档内代码示例保留原文。                                 | 修改提示词加载方式时复查。锁文件由 pnpm 生成，构建产物、依赖、个人配置等的完整排除范围见根 `.oxfmtrc.json`。                                                                                     |

调度包的 Vitest 配置也使用 Node 类型环境。仅测试项目保留 `skipLibCheck`，因为 Vite 5 的 `importGlob.d.ts` 引用浏览器 `Worker`。升级 Vitest/Vite 后运行 `pnpm --filter @smart-cooking/scheduler exec tsc -p tsconfig.test.json --skipLibCheck false`，通过后移除此例外。

## 工具链与门禁复验

- 升级 Node、pnpm 或原生依赖时，核对 `.node-version`、根 `package.json`、服务器初始化脚本和安装脚本许可。执行冻结安装、`bash scripts/check-node-range.sh <不兼容版本的 Node 可执行文件所在目录>` 和 `pnpm check:ci`。CI 还会在独立目录解包、安装生产依赖并通过发布入口请求 `/health`。
- 变更 GitHub Actions 时核实上游发布与完整提交 SHA。更新工作流或分支规则后，在验收 PR 检查真实失败、跳过、取消和修复四种结果。核对必需检查来源、合并方式和管理员绕过名单。首次验收见 [PR #1](https://github.com/Liranius/smart-cooking/pull/1)。
- 当前由维护者在 PR 审查提交范围、提交信息和已知限制。团队扩充时复查独立审批人数及是否接入 commitlint。此次 GitHub 门禁阻断范围为格式、Lint、类型、单测、构建、浏览器冒烟、运行时约束和 API 发布包验收。
