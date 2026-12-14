# @smart-cooking/sqlite-schema

SQLite 数据库 schema 定义包。包含 DDL migration、行类型和 migration runner 约定。

## 结构

- `migrations/v1__init.sql` — 初始化表和索引
- `migrations/v2__tight_dependency.sql` — 保存紧邻依赖
- `migrations/v3__session_snapshots.sql` — 按会话关联菜谱快照与工序，保留旧时间线
- `types.ts` — 与表结构一一对应的行类型接口
- `sql.d.ts` — Vite `?raw` import 类型声明
- `index.ts` — Migration 数组导出 + runner 约定

## 使用

前端通过 `?raw` 后缀导入 SQL 文本（Vite 原生支持），此包提供类型声明以使 TypeScript 编译通过。
