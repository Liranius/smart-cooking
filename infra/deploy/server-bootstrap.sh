#!/usr/bin/env bash
# Smart Cooking - Server Bootstrap (Debian 12)
# 一次性初始化, 幂等. 用法: sudo bash server-bootstrap.sh
set -euo pipefail

readonly NODE_VERSION="24"
readonly DEPLOY_USER="${DEPLOY_USER:-$(logname 2>/dev/null || echo "$SUDO_USER")}"
readonly WEB_DIR="/var/www/html/smart-cooking"
readonly API_DIR="/opt/smart-cooking/api"
readonly LOG_DIR="/var/log/smart-cooking"
readonly RELEASES_DIR="/opt/smart-cooking/releases"
readonly NGINX_SNIPPET_DIR="/etc/nginx/snippets/apps"
readonly NGINX_SNIPPET="${NGINX_SNIPPET_DIR}/smart-cooking.conf"
readonly NGINX_DEFAULT="/etc/nginx/sites-available/default"

log()  { echo -e "\033[0;32m[bootstrap]\033[0m $*"; }
warn() { echo -e "\033[0;33m[bootstrap]\033[0m $*"; }

# 1. 系统包
log "Installing system packages..."
apt-get update -qq
apt-get install -y --no-install-recommends curl ca-certificates rsync

# 2. Node.js
node_is_supported() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit(major === 24 && minor >= 21 ? 0 : 1)'
}

if node_is_supported; then
  log "Node.js v${NODE_VERSION} already installed: $(node -v)"
else
  log "Installing Node.js v${NODE_VERSION}..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash -
  apt-get install -y nodejs
  if ! node_is_supported; then
    warn "Node.js 24.21.0 or later in the 24.x line is required; found $(node -v)."
    exit 1
  fi
fi

# 3. pnpm + pm2
log "Installing pnpm + pm2..."
npm install -g pnpm@12.4.2 pm2@latest

# 4. 目录
log "Creating directories..."
mkdir -p "${WEB_DIR}" "${API_DIR}" "${LOG_DIR}" "${RELEASES_DIR}" "${NGINX_SNIPPET_DIR}"
chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "${WEB_DIR}" "${API_DIR}" "${LOG_DIR}" "${RELEASES_DIR}"

# 5. PM2 开机自启
log "Setting up PM2 startup..."
env PATH="$PATH:/usr/bin" pm2 startup systemd \
    -u "${DEPLOY_USER}" --hp "/home/${DEPLOY_USER}" >/dev/null

# 6. Nginx include 提示
if ! grep -q "snippets/apps" "${NGINX_DEFAULT}" 2>/dev/null; then
  warn "═══════════════════════════════════════════════════════════════"
  warn "  ACTION REQUIRED: 编辑 ${NGINX_DEFAULT}"
  warn "  在 server { ... } 块内添加:"
  warn ""
  warn "      include /etc/nginx/snippets/apps/*.conf;"
  warn ""
  warn "  然后执行: sudo nginx -t && sudo systemctl reload nginx"
  warn "═══════════════════════════════════════════════════════════════"
fi

cat <<'EOF'

下一步:
  1. 编辑 /etc/nginx/sites-available/default, 加 include /etc/nginx/snippets/apps/*.conf;
  2. 在 GitHub 仓库 Secrets 配置:
       SSH_HOST, SSH_USER, SSH_PRIVATE_KEY, DEEPSEEK_API_KEY  (你已配置)
       OWNER_USERNAME (自定)
       OWNER_PASSWORD_HASH  → npx argon2-cli hash 'YourPwd'
       JWT_SECRET           → openssl rand -base64 48
  3. push main, GitHub Actions 自动部署

EOF
log "Bootstrap complete."
