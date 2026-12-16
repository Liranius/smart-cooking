# 用 Docker Compose 自部署

这套配置从源码构建一个单用户实例。只需要 Docker Engine 和 Docker Compose 插件（2.30.0 或更新，支持 `env_file.format: raw`），主机无需安装 Node、pnpm、Nginx 或数据库。想先体验两菜一汤，可以直接运行[本地演示](../README.md#快速开始)。

## 首次启动

1. 克隆仓库并进入自部署目录。使用 WSL 时建议将仓库放在 Linux 文件系统中，以减少构建上下文传输时间。仅在首次安装时复制配置示例，已有 `.env.api` 请保留。

   ```sh
   git clone https://github.com/Liranius/smart-cooking.git
   cd smart-cooking/infra/self-host
   cp ../../apps/api/.env.example .env.api
   docker compose build
   ```

2. 在已构建的 API 镜像中生成随机密码、Argon2 哈希和签名密钥。以下命令只输出到终端，请在私人终端执行，将最后一行的登录密码保存在密码管理器里。

   ```sh
   docker compose run --rm --no-deps api node -e "
   const { randomBytes } = require('node:crypto')
   const password = randomBytes(16).toString('hex')
   require('argon2').hash(password).then(hash => {
     console.log('OWNER_PASSWORD_HASH=' + hash)
     console.log('JWT_SECRET=' + randomBytes(32).toString('hex'))
     console.log('Login password = ' + password)
   })"
   ```

3. 编辑 `.env.api`，按下表替换占位值。每行写 `名称=值`，不加引号，不转义或加倍哈希中的 `$`。请勿把登录密码原文写进文件，不要提交或分享文件和展开后的 Compose 配置。

   | 变量                  | 填写方式                                                                                                                         |
   | --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
   | `OWNER_USERNAME`      | 唯一账号的用户名，例如 `chef`。                                                                                                  |
   | `OWNER_PASSWORD_HASH` | 用刚才输出的第一行替换原行。                                                                                                     |
   | `JWT_SECRET`          | 用刚才输出的第二行替换原行。更换后需重新登录。                                                                                   |
   | `DEEPSEEK_API_KEY`    | API 启动要求非空。使用默认 DeepSeek 时填写有效密钥。仅验证启动和登录可用 `unused-for-smoke-test`，此时无法使用默认模型生成菜谱。 |

   限制文件的读取权限。Compose 会固定生产模式、内部端口和 Cookie 作用范围，配置只注入 API 容器。可通过 `SMART_COOKING_ENV_FILE` 指定外部配置文件的绝对路径。

4. 启动容器，等待两个服务健康。

   ```sh
   docker compose up -d --wait
   docker compose ps
   curl -fsS http://localhost:8080/smart-cooking/api/health
   ```

   健康接口的 JSON 中应有 `"status":"ok"`。用同一台电脑上的浏览器打开 [Smart Cooking](http://localhost:8080/smart-cooking/)，输入用户名和保存的登录密码。首次登录先到「资源」点「使用默认配置」，再按[使用步骤](../README.md#在手机上做一顿饭)生成菜谱、排程。

## 域名与端口

[Compose](../infra/self-host/compose.yaml) 只把 Nginx 发布到主机的 `127.0.0.1:8080`。两个容器共享网络，Nest 仍监听内部的 `127.0.0.1:3001`。对外只有一个入口。若主机端口被占用，在启动和后续管理命令的环境中设置 `SMART_COOKING_PORT`，例如 `export SMART_COOKING_PORT=8180`。

远程访问请在同一台主机上用已有的 HTTPS 反向代理转发到这个入口。为应用分配独立的域名并保留整个 `/smart-cooking/` 路径。前端路由、API、Cookie 与 PWA 使用这个固定前缀。以下是已有 HTTPS 虚拟主机中的 Nginx 示例。

```nginx
location /smart-cooking/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_read_timeout 120s;
    proxy_buffering off;
}
```

使用 `https://你的域名/smart-cooking/` 访问。保留内部 [Nginx](../infra/self-host/nginx.conf) 返回的跨源隔离响应头。生产 Cookie 带 Secure 标记，SQLite Wasm 和 PWA 需要安全上下文，请勿通过普通 HTTP 局域网地址使用。不同端口的 Cookie 也可能共享同一主机，多个实例请使用不同域名。

## 升级、备份与排查

- **数据**。菜谱、食材、设置与历史在浏览器里。升级、迁移或更换域名、协议和端口前，在「设置」导出 SQLite 备份并妥善保存。更换来源后重新登录、导入备份。导入会覆盖当前数据。
- **更新**。先记下 `git rev-parse HEAD`，获取并检出目标版本，在本目录运行 `docker compose up -d --build --wait`。更换配置后也要重新运行 `up`。回退时检出先前版本再构建，保留升级前的浏览器备份。停止并移除容器用 `docker compose down`。
- **启动失败**。用 `docker compose ps` 和 `docker compose logs --tail=60 api web` 核对状态。确认 Compose 版本、端口和配置项。登录异常时核对哈希原文和访问协议。页面刷新失败时核对外部代理是否保留路径。
- **独立验收**。在仓库根目录执行 `bash scripts/check-self-host.sh`，需 Bash、curl 和 Docker Compose。脚本用独立项目、一次性测试配置和本机端口 18080 验证登录、页面刷新、跨源隔离响应头与健康接口，结束后关闭测试容器。可传入其他空闲端口。

本流程不需要 GitHub 发布凭据或维护者的服务器。维护者现有的自动发布与回退机制见[生产部署](deployment.md)。
