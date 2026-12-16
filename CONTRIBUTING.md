# 参与 Smart Cooking

可以从复现一个问题、改进一道示例菜谱或修正文档开始。先查[已有 Issue](https://github.com/Liranius/smart-cooking/issues)和[已知限制](docs/known-issues.md)。小改动可以直接提 PR。改动存储格式、调度规则或交互流程前，建议先用[功能建议](https://github.com/Liranius/smart-cooking/issues/new?template=feature_request.yml)讨论使用场景和取舍。

## 提交反馈

- [报告问题](https://github.com/Liranius/smart-cooking/issues/new?template=bug_report.yml)时写明版本或提交、运行方式、浏览器、复现步骤和预期结果。排程问题请给出最少的菜品、步骤时长、依赖和资源数量。用示例数据复现可让其他人直接核对。
- [使用和部署求助](https://github.com/Liranius/smart-cooking/issues/new?template=help.yml)请说明卡在哪一步、已尝试哪些操作。文档问题也可以附上对应章节和修改建议。
- Issue 和 PR 是公开的。请用虚构数据，裁掉截图中的私人信息。请勿提交密码、密钥、Cookie、环境文件、原始日志、浏览器跟踪文件或数据库备份。涉及隐私或安全的细节请勿公开。

## 运行项目

Fork 仓库，从最新的 `main` 创建分支。准备 Node.js 24.21+（24.x）和 pnpm 12.4.2，在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm hooks:install
pnpm demo
```

打开[本地演示](http://127.0.0.1:4180/demo/)，即可验证选菜、调度和烹饪。演示预览使用构建产物，修改源码后重启，运行浏览器测试前按 Ctrl+C 释放 4180 端口。需要热更新、登录、持久化或模型服务时，按[本地开发](docs/development.md)配置独立的测试账号并运行 `pnpm dev`。开发与 CI 均无需安装个人 AI 工具。

## 修改和测试

先看[项目架构](docs/architecture.md)。把纯调度逻辑放在 `packages/scheduler`，Web 通过 Comlink 访问 SQLite Worker。打开已有数据库失败时保留数据并提示重试。服务端配置只供 API 使用。修复行为问题时尽量补上能复现原问题的测试。

| 改动                                 | 建议验证                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| 说明、链接和 GitHub 模板             | `pnpm format:check`，检查链接、预览和表单字段                                   |
| 应用、共享契约或调度器               | `pnpm check`，需要时用 `pnpm --filter @smart-cooking/scheduler test` 快速复测   |
| 页面、路由或打包                     | `pnpm test:e2e`，涉及演示时加跑 `pnpm test:demo`                                |
| 浏览器存储、跨源隔离、Service Worker | 同时运行 `pnpm test:webkit`，验证旧数据仍可读                                   |
| Docker 自部署                        | `bash scripts/check-self-host.sh`，环境要求见[自部署指南](docs/self-hosting.md) |

首次运行浏览器测试前执行 `pnpm --filter @smart-cooking/web exec playwright install chromium`。需要 WebKit 时把最后的参数改为 `webkit`。本地完整检查用 `pnpm check:ci`，WebKit 和 Docker 单独验证。未运行的检查请说明原因。

## 提交 Pull Request

1. 一个 PR 聚焦一个问题。保持锁文件和改动相关，避免夹带本机配置、生成物或无关格式变化。
2. 每个提交遵循 Conventional Commits，例如 `fix(scheduler): respect shared appliance capacity` 或 `docs: clarify demo setup`。Lefthook 会修复并重新暂存匹配文件，提交前后检查差异。
3. 默认向 `main` 提交 PR，说明影响、复现或验证步骤、检查结果和相关 Issue。界面变更附脱敏截图，涉及数据格式时说明兼容性和回退方式。面向用户的变化可在[变更日志](CHANGELOG.md)的「未发布」中补一条。
4. 合并前同步目标分支、解决讨论、等待 `quality-gate` 通过。仓库使用 rebase 合并，CI 逐条校验保留的提交。维护者合入 `main` 后会触发既有生产流程。普通贡献无需改版本号、打标签或操作生产环境。

贡献沿用[仓库许可](LICENSE)。引入第三方材料时保留原始来源及相应许可，参见[第三方声明](THIRD_PARTY_NOTICES.md)。
