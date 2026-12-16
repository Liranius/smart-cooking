# 项目知识

[项目笔记](knowledge)与代码一起审查。现行规则以实现、测试、README 和已批准的决定为准。只记录可核实的长期背景及来源，避免收录凭据、个人配置、完整会话和应用数据。决策替代与清理见[项目维护技能](../tools/knowledge/skills/project-knowledge/SKILL.md)。

## 日常开发与复核

完成[开发环境安装](development.md)即可检索和复核仓库笔记。应用开发、构建、测试和 CI 都无需配置 Codex 或 Basic Memory。

- `pnpm knowledge:find 持久化 --scope current --limit 5` 在当前工作树按任一关键词匹配。提议、历史和全量分别用 `pending`、`history`、`all`。
- 开始改动时用 `git rev-parse HEAD` 记录基点。交付前执行 `pnpm knowledge:check --since <起始提交>`，按候选核对来源和替代关系。脚本只读，不会推进基点。
- 变基后用 `git merge-base --is-ancestor <基点> HEAD` 确认可达性。若提交已改写，比较文件树和复核范围。无法确认、来源大改或季度复查时用 `pnpm knowledge:check --all`，按各结果集的 `nextOffset` 翻页并记录覆盖限制。
- 维护工具时运行 `pnpm check:knowledge`，它会做类型检查并调用 `pnpm test:knowledge`，用临时 Git 仓库验证安装、绑定、检索、历史和分页。`pnpm check:ci` 包含此项。

## 可选的 Codex 与 Basic Memory 集成

1. 在仓库根执行 `pnpm knowledge:init`，仅把[配置](../tools/knowledge/codex)和[技能](../tools/knowledge/skills)复制到当前工作树的 `.codex/` 和 `.agents/skills/`。已有相同文件会保留。内容冲突或遇到目录链接时会停止，先备份并对比本地定制，再决定如何合并。Git 忽略这些副本。共享改动应提交到 `tools/knowledge/` 并保留[许可](../THIRD_PARTY_NOTICES.md)。
2. 首次安装或换工作树时准备 uv，运行 `pnpm knowledge:setup`。它会先执行初始化，也可直接从这一步开始。随后准备 Python 3.12 和 Basic Memory 0.24.1，全量索引笔记并运行诊断。首次安装可能下载模型，Python 传递依赖在安装时解析。
3. 运行 `pnpm knowledge:doctor` 核对项目、工作树、MCP 握手和 SessionStart 输出。这个命令不会授予客户端信任。在 Codex 的 Hooks 设置或 CLI 的 `/hooks` 中，对照[钩子定义](../tools/knowledge/codex/hooks.json)分别审阅 SessionStart 和 PreCompact。定义变更或更换工作树后重新确认。
4. 新开项目聊天，确认启动上下文。MCP 查询显式指定 `project=smart-cooking`，用 `read_note` 读回 `smart-cooking/codex/decisions/browser-storage`。索引落后时先核对工作树，再执行 `pnpm knowledge:cli reindex --project smart-cooking --full` 并重新读回。检索不足时可直接用上面的字面查询。

### 已有工作树与回退

旧版工作树更新后，原来受 Git 管理的配置和技能可能被移除。已安装运行时的工作树执行 `pnpm knowledge:init` 补回缺失文件，再执行 `pnpm knowledge:doctor`。切回仍跟踪旧路径的分支前，先在仓库外备份本地改动。

绑定指向 `Liranius/smart-cooking` 和本地项目 `smart-cooking`。MCP、钩子和 CLI 共用 [启动器](../scripts/knowledge.mjs)。默认缓存为 `~/.cache/smart-cooking-memory`，可在启动客户端和命令行前统一设置 `SMART_COOKING_MEMORY_CACHE`。运行时和模型共享，数据库与绑定按工作树真实路径的哈希隔离。冲突时核对 `worktrees/<哈希>/binding.json` 和 `config.json`，不要跨工作树复制数据库。

如需停用，先在客户端禁用项目钩子与 MCP，关闭相关会话。对照[初始化清单](../tools/knowledge/init.mjs)仅移走本工具生成的副本，保留其他配置、项目笔记和个人修改。普通开发命令不受影响。

## 复核记录

[浏览器持久化边界](knowledge/codex/decisions/browser-storage.md)的历史复核基点为 `26bd7e7`，仅适用于该主题。存储布局、检索工具或工作树绑定变化时，核对 Worker、快照模块与浏览器用例，再确认笔记来源和读回内容。
