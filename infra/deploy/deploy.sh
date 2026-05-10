#!/usr/bin/env bash
set -euo pipefail

readonly REMOTE="${SSH_USER}@${SSH_HOST}"
readonly RELEASE_DIR="/opt/smart-cooking/releases/$(date +%Y%m%d-%H%M%S)"

STAGE=$(mktemp -d)
trap "rm -rf $STAGE" EXIT
mkdir -p "$STAGE/api" "$STAGE/web" "$STAGE/nginx"

# api 产物
cp -r dist/api/dist "$STAGE/api/dist"
cp dist/api/package.json "$STAGE/api/"
cp dist/api/pm2.config.cjs "$STAGE/api/"
cp dist/api/pnpm-lock.yaml "$STAGE/" 2>/dev/null || true

# web 产物
cp -r dist/web/. "$STAGE/web/"

# nginx 与 remote-apply
cp infra/nginx/smart-cooking.conf "$STAGE/nginx/"
cp infra/deploy/remote-apply.sh "$STAGE/"
chmod +x "$STAGE/remote-apply.sh"

# .env
cat > "$STAGE/api/.env" <<EOF
NODE_ENV=production
PORT=3001
JWT_SECRET=${JWT_SECRET}
OWNER_USERNAME=${OWNER_USERNAME}
OWNER_PASSWORD_HASH=${OWNER_PASSWORD_HASH}
DEEPSEEK_API_KEY=${DEEPSEEK_API_KEY}
COOKIE_DOMAIN=www.liranius.com
COOKIE_PATH=/smart-cooking/api
LOG_DIR=/var/log/smart-cooking
EOF
chmod 600 "$STAGE/api/.env"

ssh "$REMOTE" "mkdir -p ${RELEASE_DIR}"
rsync -az --delete "$STAGE/" "${REMOTE}:${RELEASE_DIR}/"
ssh "$REMOTE" "bash ${RELEASE_DIR}/remote-apply.sh '${RELEASE_DIR}'"

echo "Deploy complete: https://www.liranius.com/smart-cooking/"
