---
title: 烹饪数据的持久化边界
type: decision
status: accepted
project: smart-cooking
permalink: smart-cooking/codex/decisions/browser-storage
sources:
  - AGENTS.md
  - docs/architecture.md
  - apps/web/e2e/ingredients.pw.ts
  - apps/web/e2e/storage.pw.ts
  - apps/web/e2e/demo.pw-demo.ts
  - apps/web/src/demo-mode.ts
  - apps/web/src/db/sqlite.worker.ts
  - apps/web/src/db/sqlite-snapshot.ts
---

# 烹饪数据的持久化边界

- [context] 持久化约定适用于普通版。独立演示构建只使用内存数据库，不能读取、替换或重置用户的持久化数据。演示模式在构建时确定。
- [decision] 菜谱、食材与烹饪记录由浏览器端 SQLite Wasm 持久化。API 负责鉴权与模型网关，服务端代填的密钥仅由 API 进程读取。
- [consequence] 在新浏览器上下文复用登录 Cookie 可以恢复身份，但不会迁移食材。验证跨会话数据恢复时要单独导入备份，并检查损坏的备份不会覆盖已恢复的数据。
- [consequence] 浏览器升级后仍需按已有布局打开数据库。遇到锁冲突、访问失败或损坏时保留原数据并提示重试，防止空库遮住已有记录。
