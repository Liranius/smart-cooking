# Smart Cooking — 智能烹饪规划 PWA

基于 LLM 的烹饪规划工具。输入今天想做的菜，自动生成总耗时最短的多菜烹饪工序。

## 在线访问

https://www.liranius.com/smart-cooking/

## 功能

- 多道菜同时规划：输入菜名 → LLM 生成结构化菜谱 → 调度算法计算最优工序
- 食材管理：Tag 式勾选/反选/添加 → 重生成菜谱
- 烹饪执行：甘特图时间轴 + 步骤清单 + 进度追踪
- 本地持久化：SQLite Wasm（OPFS），离线可用
- 资源管理：厨房工具/设备配置（含互斥设备如微烤一体机）
- 数据导出/导入：标准 SQLite 格式

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | React 18 + Vite 5 + TypeScript |
| 样式 | Tailwind CSS + shadcn/ui |
| 路由 | React Router v6 |
| 状态 | Zustand + TanStack Query |
| 本地 DB | @sqlite.org/sqlite-wasm (OPFS SAHPool VFS) |
| PWA | vite-plugin-pwa (Workbox) |
| 后端 | NestJS 10 + Node 20 |
| 鉴权 | JWT (httpOnly cookie) + argon2 |
| LLM | DeepSeek / OpenAI / Claude |
| 部署 | Nginx + PM2 + GitHub Actions |

## 快速开始（开发）

```bash
# 安装依赖
pnpm install

# 启动后端（端口 3001）
cp apps/api/.env.example apps/api/.env
# 编辑 apps/api/.env 填入真实值
pnpm --filter @smart-cooking/api start:dev

# 启动前端（端口 5173，代理 API 到 3001）
pnpm --filter @smart-cooking/web dev

# 访问 http://localhost:5173/smart-cooking/
```

## 项目结构

```
smart-cooking/
├── apps/
│   ├── web/        # React PWA
│   └── api/        # NestJS LLM Gateway
├── packages/
│   ├── shared-types/   # 领域类型定义
│   ├── recipe-schema/  # LLM I/O Zod Schema
│   ├── scheduler/      # RCPSP 调度算法（纯函数）
│   └── sqlite-schema/  # SQLite DDL + 行类型
├── infra/
│   ├── nginx/          # Nginx snippet
│   └── deploy/         # 部署脚本
├── .github/workflows/  # CI/CD
└── docs/               # 文档
```

## 架构概览

参见 [BLUEPRINT.md](BLUEPRINT.md) 获取完整架构设计与编码计划。

- **数据全在前端**：业务数据仅落 SQLite Wasm，后端无业务数据库
- **后端仅作 LLM Gateway**：鉴权 + 转发 + 校验 + 代填 DeepSeek key
- **调度算法纯函数**：RCPSP List Scheduling + Critical Path Priority
- **不可变历史**：已生成菜谱、跨日 session 不可修改

## 部署

1. 服务器初始化：`sudo bash infra/deploy/server-bootstrap.sh`
2. 配置 GitHub Secrets（见 [docs/SECRETS.md](docs/SECRETS.md)）
3. Push 到 main 分支，GitHub Actions 自动部署

## 故障排查

| 问题 | 检查 |
|------|------|
| API 502 | `pm2 logs smart-cooking-api` 查看后端日志 |
| 页面空白 | DevTools → Application → Service Worker → Unregister, 刷新 |
| 数据库异常 | 设置页 → 导出备份 → 重新导入 |
| LLM 超时 | 检查 `DEEPSEEK_API_KEY` 环境变量，或切换 provider |
| Nginx 502 | `sudo nginx -t && sudo systemctl reload nginx` |
