# Vibe Coding 工程化落地方案（历史备忘录）

> 本文保留早期协作设想，勾选状态和时间安排仅反映当时的规划。当前开发命令见 [README](../README.md#工程检查)，采用决定、验收结果和待复核条件见[工程维护记录](engineering-maintenance.md)。项目知识按[知识维护说明](project-knowledge.md)管理。

---

## 一、个人开发场景

面向开发者个体的工作流、质量保障和知识积累。

### 工具链

- [ ] **AI 编码助手**：Claude Code / Codex CLI 等，统一团队工具避免碎片化
- [ ] **自动格式化**：Oxfmt hook（`PostToolUse` on `Edit|Write`），每次编辑自动执行 —— 已配置于 `.claude/settings.json`
- [ ] **敏感文件保护**：hook 拦截 `.env` 文件的直接编辑 —— 已配置于 `.claude/settings.json`
- [ ] **类型检查**：通过 `pnpm typecheck` 检查工作区各包及根目录测试
- [ ] **单元测试**：Vitest，配合 AI 生成边界用例，不能只依赖 AI 生成的 happy path 测试

### 工作流

- [ ] **TDD 流程**：需求 → 写测试 → AI 生成实现 → 跑测试验证 → 重构。AI 加速的是"生成实现"这一步，不是替代整个循环
- [ ] **验证再声称完成**：跑 `pnpm typecheck && pnpm lint && pnpm test` 通过后再说"做好了"，不凭感觉
- [ ] **小步提交**：每个 commit 做一件事，commit message 写 WHY 不写 WHAT
- [ ] **E2E 手动验证**：涉及 UI 改动时，用 Playwright 或浏览器手动验证关键路径（AI 不会替你做这一步）

### 知识积累

- [ ] **CLAUDE.md 持续更新**：每次发现 AI 反复踩坑的点、新发现的代码约定、架构决策，追加到 CLAUDE.md 或 project-conventions skill
- [ ] **Skill 沉淀**：重复性工作流（如特定模块的 CRUD 模式）封装为 skill，下次 AI 直接加载而非每次口头描述
- [ ] **个人配置与项目配置分离**：`settings.local.json` 放个人偏好和权限（不提交），`settings.json` 放共享 hooks 和团队约定（提交）

---

## 二、团队协作场景

面向交付效率、质量控制和知识传承。

### 知识基础设施（AI 可读的团队共识）

- [ ] **CLAUDE.md 作为团队资产**：不只是 AI 的 context，更是团队对架构共识的显式声明。新人 onboarding 不再依赖口口相传
- [ ] **project-conventions skill 维护**：技术锁定（pnpm/React/NestJS/Vitest）、架构规则（数据库在前端、后端无状态）、依赖流向图 —— 保持与代码同步
- [ ] **共享 agents 目录**：`.claude/agents/` 下的专项 agent（如 security-reviewer）全团队复用，统一审查标准
- [ ] **共享 hooks**：`.claude/settings.json` 中的 Oxfmt、`.env` 保护等 hooks，新人 clone 即生效

### 质量门分层

| 层次       | 负责者   | 检查内容                               | 落地手段                      |
| ---------- | -------- | -------------------------------------- | ----------------------------- |
| 语法/格式  | 机器     | 缩进、引号、分号                       | Oxfmt hook 自动               |
| 类型/规则  | 机器     | 类型错误、lint 违规                    | `pnpm typecheck`、`pnpm lint` |
| 安全/边界  | AI agent | SQL 注入、XSS、未处理异常              | CI: security-reviewer agent   |
| 契约一致性 | AI agent | `shared-types` 变更是否同步 Zod schema | CI: 专项 agent 检查           |
| 架构一致性 | 人       | AI 代码是否遵循项目分层和模式          | CR 焦点                       |
| 知识传递   | 人       | diff 中是否有需写入 CLAUDE.md 的新约定 | CR 焦点                       |

- [ ] **分层 CR 实践**：人不再审查格式和语法（机器做了），聚焦于 AI 生成代码的架构融合度和隐性知识传递
- [ ] **Agent-driven CI**：在 CI 流水线中集成 AI reviewer agent，自动检测安全漏洞和边界缺失
- [ ] **Schema 一致性自动校验**：PR 修改 `shared-types` 时，自动检查 `recipe-schema` 的 Zod schema 是否同步更新
- [ ] **AI 生成代码比例感知**：CI 中统计 AI 辅助比例（非追责，用于感知哪些模块正在被 AI 重塑，需要额外人工关注）

### 测试策略

- [ ] **Contracts over implementations**：跨模块通信靠 `shared-types` + Zod schema 约束，实现可以换，接口合约不可无声破坏
- [ ] **Snapshot 回归测试**：对 AI 高频重构的纯函数模块（如 `scheduler`），用 snapshot 兜底行为一致性
- [ ] **关键路径 E2E**：团队维护少量 E2E smoke test，覆盖核心用户流程。AI 很难测试完整路径，这是人的责任
- [ ] **AI 辅助测试生成**：PR 修改函数签名或新增 API 时，用 agent 生成缺失的边界用例作为 test plan 补充

### 协作规范

- [ ] **决策可追溯**：重大架构决策的 AI 对话产物（plan、findings）归档到 `docs/superpowers/` 对应目录
- [ ] **PR 描述规范**：包含 AI 辅助程度说明、验证步骤、已知限制
- [ ] **Onboarding 流程**：新成员入职时，先阅读 CLAUDE.md + project-conventions，再配置 AI 工具，最后接触代码 —— AI 时代的知识传递顺序变了

---

## 三、优先级排序

### 立即可做（已有基础）

1. CLAUDE.md + project-conventions 维护（已有）
2. Oxfmt + .env 保护 hooks（已迁移到 `settings.json`）
3. Typecheck + Lint + Test CI 流水线（已有）

### 短期推进（1-2 周）

4. CI 中集成 security-reviewer agent
5. Schema 一致性检查 agent
6. 关键路径 E2E smoke test
7. PR 描述模板

### 中期建设（1-3 月）

8. AI 生成代码比例统计（感知用）
9. Snapshot 回归测试覆盖 scheduler 等纯函数模块
10. Onboarding 文档化流程
11. 决策归档规范建立
