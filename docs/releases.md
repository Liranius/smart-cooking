# 发布 Smart Cooking 版本

[生产部署](deployment.md)和[公开版本](https://github.com/Liranius/smart-cooking/releases)独立运行。合入 `main` 后，既有的 CI 和 Deploy 继续发布维护者实例。新增的 [Release draft](../.github/workflows/release.yml) 仅接受手动触发，不推送分支、不发布 npm 包或容器镜像，也不调用 Deploy。它最多创建一份供维护者审核的 GitHub Release 草稿。

## 选择版本

- 整个仓库使用同一应用版本，标签不带 `v`。稳定版采用 `主版本.次版本.修订号`。兼容修复升修订号，兼容功能升次版本，不兼容的变化需明确迁移办法。预发布可用 `-alpha.N`、`-beta.N`、`-rc.N`，依次推进，正式版排在同一版本的预发布之后。
- 版本从根 `package.json` 读取。选择比当前版本更高、尚未使用的版本。检查远端标签和 Releases（含草稿），不要覆盖、移动或批量推送旧标签。仓库初始化时已有的包版本不代表已在 GitHub 发布。
- [变更日志](../CHANGELOG.md)顶部的「未发布」按用户影响描述功能、修复和升级注意事项。需要时注明数据库备份、配置变化和回退限制。每项以 `- ` 开头，分类使用三级标题。二级标题留给「未发布」和版本号。

## 准备版本 PR

从最新 `main` 新建分支，确认工作区干净。以下以 `0.1.0-beta.2` 举例，请换成选定版本。在仓库根使用项目指定的 Node 版本，无需安装额外发布工具。

```sh
node scripts/release.mjs preview 0.1.0-beta.2
node scripts/release.mjs prepare 0.1.0-beta.2
git diff
node scripts/release.mjs notes 0.1.0-beta.2
node --test scripts/release.test.mjs
pnpm check:ci
```

1. `preview` 只读，验证版本递增、工作区一致性和待发布条目，显示预期说明。
2. `prepare` 改写根目录及各工作区的包版本、Web 设置页和 API 健康接口的应用版本。在「未发布」下面建立新的版本节并保留历史。OpenAPI 与 Swagger 标注的接口版本独立维护。检查差异，确认没有夹带无关改动。
3. `notes` 校验已准备的版本并提取最新版本节。其他版本与后来加入「未发布」的内容不会进入本次说明。
4. 用常规 PR 提交，例如 `chore(release): prepare 0.1.0-beta.2`。合并后确认 `main` 的 CI、CodeQL 和生产部署通过，记下实际合入的提交。若期间又合入改动，请核对范围，必要时先修订说明。

## 预览、创建和发布

1. 在 [Actions → Release draft](https://github.com/Liranius/smart-cooking/actions/workflows/release.yml) 选择 `main`，输入完整版本号，保持 `create_draft` 关闭。检查运行摘要中的提交和说明。
2. 确认无误后对相同版本再次手动运行，勾选 `create_draft`。工作流核对当前提交的 push CI、包版本、应用显示版本、变更日志及远端标签。创建前再次确认分支没有前移，并检查是否已有草稿。预发布版本自动勾选 Pre-release。
3. 在 Releases 打开草稿，逐项核对标签、目标提交、预发布标志、变更范围和迁移说明。确认后由维护者手动点击 **Publish release**。发布后确认标签解析到预期的完整提交，并从 Release 页面检查源码下载和发布说明。

如果运行被拒绝，检查主分支 CI、版本号、重复标签或已有草稿。已存在的草稿请在 Releases 中审阅。放弃草稿不会撤销合并或回滚线上应用。已发布版本有误时保留原标签，按同一流程发布修订版本。线上故障按[生产部署指南](deployment.md)处理。
