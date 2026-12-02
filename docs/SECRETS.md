# GitHub Actions Secrets 配置指引

| Secret                | 说明                            | 生成方法                  |
| --------------------- | ------------------------------- | ------------------------- |
| `SSH_HOST`            | 服务器 IP                       | `203.0.113.10`            |
| `SSH_USER`            | SSH 登录用户                    | （已有）                  |
| `SSH_PRIVATE_KEY`     | SSH 私钥（含开头 `-----BEGIN`） | （已有）                  |
| `DEEPSEEK_API_KEY`    | DeepSeek API Key                | （已有）                  |
| `OWNER_USERNAME`      | 后端登录用户名                  | 自定，如 `liranius`       |
| `OWNER_PASSWORD_HASH` | argon2id 哈希                   | 见下方                    |
| `JWT_SECRET`          | JWT 签名密钥                    | `openssl rand -base64 48` |

## 生成 OWNER_PASSWORD_HASH

```bash
npx --yes argon2-cli@latest hash 'your-strong-password'
# 复制 $argon2id$... 整段
```

或在任意机器：

```bash
node -e "import('argon2').then(a => a.hash('your-pwd').then(console.log))"
```

## 生成 JWT_SECRET

```bash
openssl rand -base64 48
```
