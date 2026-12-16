# Smart Cooking

在仓库根目录使用 pnpm。开发、质量检查及 Git hooks 的安装命令见 [本地开发与工程检查](docs/development.md#工程检查)，应用结构、存储和调度约束见[项目架构](docs/architecture.md)。

- `apps/web` 通过 SQLite Wasm 持久化业务数据。`apps/api` 负责鉴权和 LLM 网关。服务端代填的 DeepSeek 密钥及鉴权配置仅提供给 API 进程。
- 只通过 Comlink 调用 SQLite Worker。打开已有数据库失败时保留原数据并提示重试。调度逻辑留在 `packages/scheduler`，不依赖页面、网络或数据库。
- 不直接改写本机私有的 `.env` 和 `.env.*` 文件。配置示例维护在 `apps/api/.env.example`，只使用占位值。
- 共享契约分别维护在 `packages/shared-types` 和 `packages/recipe-schema`。变更后运行根级 `pnpm check` 验证消费方。修改页面入口、路由或打包配置时，再运行 `pnpm test:e2e`。
- 交付时记录实际运行的检查及结果。生成物、缓存、浏览器报告和个人配置由 Git 忽略。
- 开始实质改动时记下 HEAD，按[项目知识维护技能](tools/knowledge/skills/project-knowledge/SKILL.md)查询 `smart-cooking`。已配置 Basic Memory 时先查 MCP，未启用时直接用 `pnpm knowledge:find`。收尾运行 `pnpm knowledge:check --since <起始提交>`，只维护有长期价值且经核实的知识。只读问答不写笔记。安装、回退与复核记录见[项目知识](docs/project-knowledge.md)。
- 新增规则抑制、路径排除或依赖兼容放宽时，在[工程维护记录](docs/engineering-maintenance.md)写明范围、影响、验证方式和可移除条件。临时方案就近写 `TODO:` 并引用主记录。交接前复核本次变更涉及的记录。

<!-- CODEGRAPH_START -->

## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.

<!-- CODEGRAPH_END -->
