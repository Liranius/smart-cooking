# 项目知识

用代码、测试、README 和已批准的决定判断现行规则。稳定背景及其来源保存在 `docs/knowledge/`，和实现一起审查。请勿收录凭据、个人配置、完整会话或应用数据库。日常检索、决策替代和清理方式见[项目维护技能](../.agents/skills/project-knowledge/SKILL.md)，第三方范围见[许可说明](../THIRD_PARTY_NOTICES.md)。

## 首次使用

1. 在仓库根执行 `pnpm install --frozen-lockfile`。准备 uv，确保 `uv --version` 可用，也可将 uv 放入本项目缓存的 `bin/`。
2. 执行 `pnpm knowledge:setup`。该步骤用 uv 准备 Python 3.12 和 Basic Memory 0.24.1，全量索引当前工作树的笔记并检查 MCP 握手和 SessionStart 上下文。首次安装可能下载模型。Python 传递依赖在安装时解析。
3. 执行 `pnpm knowledge:doctor`，核对项目名、工作树和工具清单。切换工作树后重新执行 setup。该命令单独调用钩子，只能验证组件输出。
4. 在 Codex 桌面端选中 `smart-cooking` 项目，从输入框附近的 `Review hooks` 或 `Settings → Hooks` 打开审阅界面。使用 CLI 时可在仓库根目录输入 `/hooks`。核对来源为本项目的 [`.codex/hooks.json`](../.codex/hooks.json)，按需分别审阅并信任 `SessionStart` 和 `PreCompact`。钩子启用和受信任是两个状态，定义变更后需重新审阅。详见 [Codex 钩子信任说明](https://learn.chatgpt.com/docs/hooks#review-and-trust-hooks)。
5. 新开项目聊天，分别核对启动时收到的 Basic Memory 上下文和原生工具清单。等待 MCP 服务启动后用 `read_note` 读取 `smart-cooking/codex/decisions/browser-storage`，确认能读到本工作树的持久化约定。排查时区分客户端未加载工具、启动钩子未执行和索引滞后三种情况。

`.codex/basic-memory.json` 绑定 `Liranius/smart-cooking` 和本地项目 `smart-cooking`。`.codex/config.toml`、`.codex/hooks.json` 和 `pnpm knowledge:cli` 通过 `scripts/knowledge.mjs` 解析同一 Git 根目录。默认缓存为 `~/.cache/smart-cooking-memory`，可以在启动客户端和命令行前统一设置 `SMART_COOKING_MEMORY_CACHE`。仅安装包、模型和运行时共享，数据库与绑定按工作树真实路径的哈希隔离。绑定冲突时先检查 `worktrees/<哈希>/binding.json` 与 `config.json`，不要跨目录复制数据库。

## 开发与复核

- 若 MCP 内容落后于磁盘文件，先核对当前工作树和笔记路径，再执行 `pnpm knowledge:cli reindex --project smart-cooking --full`。用 `read_note` 核对修订过的正文和来源。普通增量索引可能跳过已有笔记。
- MCP 查询显式指定 `project=smart-cooking`，先检索少量候选再核对来源。中文召回不足或运行时不可用时用 `pnpm knowledge:find 持久化 --scope current --limit 5`。字面查询只匹配本工作树 Markdown 的任一关键词。提议、历史和全量分别用 `pending`、`history`、`all`。
- 开始任务时记录 HEAD，交付前执行 `pnpm knowledge:check --since <起始提交>`。季度复查或来源大改时执行 `pnpm knowledge:check --all`，按各结果集的 `nextOffset` 分页，核对来源、替代关系和遗留项。脚本只列候选，不更新笔记或复核基点。
- `--since` 要求基点属于当前 HEAD 的历史。变基合入后，先用 `git merge-base --is-ancestor <基点> HEAD` 核实可达性。若提交已改写，比较新旧提交的 Git 树和复核范围。无法确认对应关系时运行 `pnpm knowledge:check --all`，记录历史覆盖限制。
- 根目录的 `pnpm test:knowledge` 使用隔离的临时 Git 仓库，覆盖路径、错误绑定、历史状态、分页和回退。日常质量检查无需 uv、模型或数据库。

## 复核记录

2026-12-08 复核 `769505e` 以来未提交的存储约定，核对 SQLite Worker、快照模块和浏览器用例。增量索引后仍读到旧笔记，缺少浏览器升级后的恢复规则及快照来源。全量重建后，根目录与 `apps/web` 启动的两个 MCP 进程都读回了修订内容。未提交改动保留原复核基点。

维护人 Liranius。2026-12-08 首次接入，以 `769505e` 和本轮工作区为范围，核对 AGENTS、CLAUDE 和食材恢复用例，收录浏览器持久化边界。首次接入前没有可追溯的知识复核基点。未提交改动单列，合入后以实际复核过的提交记录后续基点。下次在工程季度复查或存储边界变更时复核。

本次环境为 Windows、Node 24.21.0、pnpm 12.4.2、uv 0.13.6、Python 3.12.16。setup 和 doctor 已通过，MCP 返回 27 个工具，SessionStart 返回项目上下文。两个独立进程通过项目 MCP 配置从根目录和 `apps/web` 读回同一笔记。CLI 读回、中文字面回退与全库检查已验证。

### 2026-12-08 跨会话验收

- 在 `develop` 的 `769505e` 工作区新建两个独立 Codex 聊天。两者都自动加载原生 MCP 并调用 `read_note`。第二个聊天用 `search_notes` 查询「打开失败」，读回持久化决策并对照 Worker、快照模块、页面和浏览器用例核实已有数据库的保护规则。
- 临时 Git 仓库沿用项目启动器和配置，使用独立数据库。第一个聊天通过 `node scripts/knowledge.mjs cli tool write-note` 写入随机码。未向第二个聊天提供码值，它通过 `search-notes` 和 `read-note` 找到并读回完全相同的值。只读阶段探针与五份项目知识文件的 SHA-256 均未变化。验证后清理了临时仓库和对应缓存。
- 首次验证中，`pnpm knowledge:doctor` 能返回上下文，前三个桌面聊天均未观察到自动注入。当时本机 `hooks/list` 显示 `SessionStart` 已启用但仍为 `untrusted`。原生 MCP 可用不能证明钩子已获信任。
- 维护者在桌面端审阅后，本机 `hooks/list` 确认本项目 `SessionStart` 已启用且为 `trusted`，配置无错误或警告。保持钩子原文不变，按其入口分别从根目录模拟 `startup`、从 `apps/web` 模拟 `resume`，两次都在 30 秒内返回 `smart-cooking` 的项目上下文，标准错误为空。
- 信任生效后另开只读桌面聊天，验收提示未提供预期项目焦点或任务状态。该聊天在首次回复中识别出 `smart-cooking`、`code/dev` 和空的任务、决策及近期会话摘要。核对聊天记录，回复前没有工具调用或文件读取。桌面端新聊天的 `SessionStart` 自动注入复验通过。变更钩子定义或切换工作树后，重新核对信任状态和新聊天首次接收的内容。

### 2026-12-08 提交后复核与隔离样本验收

从 `769505e` 复核到 `main` 上的 `47f840e`，包含同步的基线 `af4eb64`。分两页核对 71 个变更路径。唯一现行决策是[浏览器持久化边界](knowledge/codex/decisions/browser-storage.md)。核对 SQLite Worker、快照实现和存储回归用例后，确认来源齐全，未发现需要修订的规则或遗留告警。

使用无远端的样本仓库的两个工作树验证维护流程，样本中的供应商约定仅用于测试。

- 两个开发聊天分别收到业务要求。第一个主动记录了 30 秒超时和幂等请求的重试条件，8 项行为测试通过。第二个在供应商撤回保证后将旧决策标为 `superseded`，新决策关联原文、实现和测试，7 项行为测试通过。两个聊天使用的样本内缓存未安装运行时，采用项目的字面检索和来源检查。
- 在样本里另行提交一份 `open` 提议后重建索引。第三个聊天通过 Basic Memory 只读查询，先命中旧决策，再逐一核对三份笔记、代码与测试，确认现行约定为 45 秒且禁止自动重试，能区分历史例外与未批准提议。前后 13 个跟踪文件的 SHA-256 相同，工作区保持干净。
- 两个工作树通过各自的 MCP 写入同名笔记，重启后按同一永久标识分别读回各自的随机值。两次仅按标题检索正文短语均返回空结果，限定 5 条的本地检索找到了唯一现行依据。精确命中旧标题时，历史检索可追到唯一后继。
- 从规则修改前的提交复查，能找回仅查末次提交时遗漏的来源改动。模拟外部契约变化时，全库复核列出了来源未变和仅有外部依据的笔记。分页遇到告警时未自动推进复核记录。合并重复笔记并迁移入链后，告警从两条降至零，历史快照哈希不变。

### 2026-12-08 变基后的浏览器持久化复核

[PR #9](https://github.com/Liranius/smart-cooking/pull/9) 变基前的 `b61d81b` 已不属于 `main` 历史。其 Git 树与合入后的 `47f840e` 完全相同。已从 `47f840e` 补查到 **`26bd7e7`**，以此作为该主题的下次复核基点。这段历史中 9 个路径发生变化，决策正文和 6 个来源均未改动。全库检查仅有这份现行决策，来源齐全，无告警。MCP 读回内容与仓库原文一致。

本轮检查器和回归用例在复核基点之后单独提交。用同一文件树改写提交的隔离样本验证，旧基点会被拒绝，全库复核仍能找回现行决策。存储布局、检索工具或工作树绑定方式变化时重新核对。
