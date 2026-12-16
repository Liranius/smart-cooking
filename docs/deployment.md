# Smart Cooking 生产部署

本文记录维护者如何发布 [Liranius/smart-cooking](https://github.com/Liranius/smart-cooking) 的线上实例。只想在本机运行应用，请看[本地开发](development.md)。

[发布接收程序](../infra/deploy/receive.py)会向原仓库核对提交和产物，[激活脚本](../infra/deploy/remote-apply.sh)会检查 `www.liranius.com`。Fork 后直接运行这套流程仍会指向原仓库和站点。独立部署需要先调整仓库、域名、目录和 [Nginx 配置](../infra/nginx/smart-cooking.conf)。

## 服务器准备与发布

1. 在 Debian 12 上准备 Python 3、OpenSSH、sudo、curl、tar、xz、Nginx 与 systemd。确认 HTTPS 虚拟主机已包含 `/etc/nginx/snippets/apps/*.conf`。管理员从受审查的源码执行 `sudo env DEPLOY_SSH_USER="$DEPLOY_SSH_USER" bash infra/deploy/server-bootstrap.sh /path/to/deploy.pub`，安装应用运行时、服务和受限发布账号。更改服务器接收程序时重新执行此命令。
2. 配置服务器的生产环境文件和 GitHub 的 `production` 环境，详见[生产部署凭据](SECRETS.md)。API 和 Web 的线上目录与 `/opt/smart-cooking/releases` 须位于支持 Linux 目录交换的同一文件系统。
3. PR 合入 `main` 后，成功的 CI 自动触发 Deploy。它发布同一次 CI 的 Web 和 API 产物，验证公网登录入口和健康接口。手动重发可执行 `gh workflow run deploy.yml --ref main -f run_id=<当前 main 成功的 push CI 编号>`。
4. 激活检查失败会还原上一版 API、Web 和 Nginx 配置。最近三次成功发布的备份保存在 `/opt/smart-cooking/releases/ci-*`，其中 `.published` 记录发布 SHA，`api/` 和 `web/` 保存切换前的内容。

[初始化脚本](../infra/deploy/server-bootstrap.sh)按 [Node 版本文件](../.node-version) 和 [packageManager](../package.json) 安装运行时与 pnpm，并安装 PM2。systemd 通过 [smart-cooking-api.service](../infra/deploy/smart-cooking-api.service) 管理 API 进程。

## 服务排查

- 出现 502 时，先用 `systemctl status smart-cooking-api` 和 `journalctl -u smart-cooking-api` 检查服务状态与日志。确认本机的 `http://127.0.0.1:3001/health` 能正常响应。
- 检查 Nginx 代理和静态文件路径。配置有调整时执行 `sudo nginx -t && sudo systemctl reload nginx`。
- 登录、浏览器存储和模型调用问题见[应用排查](development.md#应用排查)。
