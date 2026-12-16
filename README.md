<p align="center">
  <img src="apps/web/public/icon-192.png" width="72" alt="">
</p>

<h1 align="center">Smart Cooking</h1>

<p align="center">
  <strong>一个人，两个灶头，几道菜怎么穿插着做？</strong><br>
  选好菜谱，设好锅具、灶头和人手，Smart Cooking 就会把整顿饭排成一条时间轴。
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> ·
  <a href="#在手机上做一顿饭">手机预览</a> ·
  <a href="docs/self-hosting.md">Docker 自部署</a> ·
  <a href="docs/architecture.md">项目架构</a> ·
  <a href="CONTRIBUTING.md">开发指南</a> ·
  <a href="https://github.com/Liranius/smart-cooking/issues/new/choose">问题反馈</a>
</p>

![桌面端的烹饪甘特图和步骤清单，玉米胡萝卜汤、蒜香拍黄瓜和番茄炒蛋共用一条 30 分钟的时间轴](docs/images/cooking-timeline.png)

这顿饭有 **两菜一汤、11 个步骤**。第 8 分钟，汤转小火，腾出手来拍黄瓜。第 11 分钟，黄瓜撒盐静置，正好切番茄、打鸡蛋，用另一个灶头炒菜。最后拌匀黄瓜、盛汤，预计第 30 分钟开饭。

## 在手机上做一顿饭

<p align="center">
  <img src="docs/images/kitchen.png" width="32%" alt="厨房资源，两个燃气灶、一个汤锅和一个炒锅">
  <img src="docs/images/recipe.png" width="32%" alt="玉米胡萝卜汤的食材用量、步骤和预计时间">
  <img src="docs/images/cooking-steps.png" width="32%" alt="烹饪中的步骤清单，已完成的步骤带有删除线">
</p>

1. **配好厨房。** 首次登录后打开「资源」，选择「使用默认配置」，再按自家的灶头、锅具和人手调整数量。
2. **选菜和改菜。** 在「今日烹饪」输入菜名，让 AI 生成菜谱，也可以直接选用已存菜谱。调整食材和用量，或写下“少放油”之类的要求重新生成。
3. **照着时间轴做。** 点「生成烹饪工序」，核对步骤和资源提示后开始烹饪。每做完一步就点「完成」。
4. **下次接着用。** 在「历史」里查看当时的菜谱、用量和工序。把往日计划复制到今天，就能按现在的厨房配置重新排程。

_截图来自本地运行的 Smart Cooking，使用固定的示例菜谱。应用根据步骤依赖和厨房资源计算时间轴，实际用时会有差异。_

## 快速开始

### 先试一顿饭

本地演示使用截图中的三道菜和默认厨房。**无需账号、API 服务或模型密钥。**

准备 Node.js 24.21+（24.x）和 pnpm 12.4.2，然后执行以下命令。

```sh
git clone https://github.com/Liranius/smart-cooking.git
cd smart-cooking
pnpm install --frozen-lockfile
pnpm demo
```

打开 [本地演示](http://127.0.0.1:4180/demo/)，点击「查看 3 道菜谱」→「生成烹饪工序」→「开始烹饪」。也可以取消一道菜，或在「资源」里改成一个灶头再排程。演示只使用内存，刷新或点击「重新体验」会重置数据。按 Ctrl+C 停止服务。

### 使用自己的账号和菜谱

- **Docker 自部署**。按[自部署指南](docs/self-hosting.md)构建并启动 Web 和 API，可使用自己的域名，无需维护者的发布环境。
- **本地开发**。安装上面的依赖后，在仓库根目录准备 API 配置。已有配置时请保留。

```sh
cp apps/api/.env.example apps/api/.env
```

按[本地账号配置](docs/development.md#配置本地账号)填写用户名、密码哈希、JWT 密钥和模型配置。运行 `pnpm dev`，打开 [本地应用](http://localhost:5173/smart-cooking/)，用刚设置的账号登录。每个实例使用一个预设账号。[维护者的在线实例](https://www.liranius.com/smart-cooking/)仅供个人使用，不开放注册。

## 数据和使用限制

- **数据保存在当前浏览器。** 换设备前在「设置」中导出 SQLite 备份，登录同一账号不会同步数据。**导入会覆盖当前数据库。**
- **断网后别关闭页面。** 已登录的页面仍可用已存菜谱排程、保存计划和烹饪状态。刷新或重新打开应用需要联网，单步勾选也会丢失。用 AI 生成或重新生成菜谱时，应用会通过 API 将本次请求所需的数据发送给模型服务。
- **排程是估算。** 调度器尽量减少等待，无法保证最短用时。微烤一体机等设备的互斥功能需要关联到同一台设备。更多排程示例见[已知限制](docs/known-issues.md)。

## 项目维护与反馈

Smart Cooking 由作者个人维护，主要根据日常做饭的需要更新。**目前暂不接收外部 Pull Request（PR）。** 欢迎通过 [Issue](https://github.com/Liranius/smart-cooking/issues/new/choose) 报告问题、提出建议或询问使用和部署方法。

Smart Cooking 是一款中文 PWA。React 前端用 SQLite Wasm 保存数据，浏览器在本地完成[多菜调度](docs/architecture.md#调度与资源约束)。NestJS API 负责登录和调用 DeepSeek、OpenAI 或 Claude。

[开发与反馈指南](CONTRIBUTING.md) · [版本记录](CHANGELOG.md) · [本地开发与工程检查](docs/development.md) · [维护者部署流程](docs/deployment.md)

项目采用 [MIT 许可](LICENSE)。随仓库提供的部分开发工具和模板另有许可，见[第三方声明](THIRD_PARTY_NOTICES.md)。
