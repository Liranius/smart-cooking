# 生产部署凭据

GitHub Actions 使用名为 `production` 的 environment。它的部署分支策略只允许 `main`。

| 类型               | 名称              | 内容                                                               |
| ------------------ | ----------------- | ------------------------------------------------------------------ |
| Environment secret | `SSH_PRIVATE_KEY` | 项目专用 Ed25519 私钥，供非交互式 SSH 使用。                       |
| Environment secret | `SSH_HOST`        | 生产服务器主机名或 IP。                                            |
| Environment secret | `SSH_USER`        | 服务器初始化时指定的受限发布账号。                                 |
| Environment secret | `SSH_KNOWN_HOSTS` | 从已验证的管理连接取得的主机公钥，格式为 `主机 ssh-ed25519 公钥`。 |

服务器管理员用 `sudo env DEPLOY_SSH_USER="$DEPLOY_SSH_USER" bash infra/deploy/server-bootstrap.sh /path/to/deploy.pub` 安装或更新受限接收程序与公钥。轮换时同步更新 environment 私钥。服务器上的 `/etc/smart-cooking/production.env`由 root 持有，权限为 `0640`，用户组为 `smart-cooking`。首次安装应从已有生产配置迁移，或按 `apps/api/.env.example` 填写生产值，包括账号、密码哈希、JWT 和模型服务密钥。生产 API 从该文件读取配置。

部署账号只可执行固定的接收程序。该程序从 GitHub 读取本仓库成功的 main push CI 记录，核对最新提交及两个 ZIP 的 SHA-256，然后以应用账号安装 API 依赖。应用配置和管理账户密码保存在服务器或本机的私有配置中。
