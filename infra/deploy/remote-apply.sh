#!/usr/bin/env bash
set -euo pipefail

readonly RELEASE_DIR="$1"
readonly API_DIR="/opt/smart-cooking/api"
readonly API_DIR_PREV="/opt/smart-cooking/api.prev"
readonly WEB_DIR="/var/www/html/smart-cooking"
readonly NGINX_SNIPPET="/etc/nginx/snippets/apps/smart-cooking.conf"
readonly RELEASES_KEEP=3

cd "$RELEASE_DIR/api"
pnpm install --prod --frozen-lockfile --ignore-scripts

# API 切换
if [ -d "$API_DIR" ]; then
  rm -rf "$API_DIR_PREV"
  mv "$API_DIR" "$API_DIR_PREV"
fi
mv "$RELEASE_DIR/api" "$API_DIR"

mkdir -p /var/log/smart-cooking

# PM2 reload
if pm2 describe smart-cooking-api >/dev/null 2>&1; then
  pm2 reload smart-cooking-api --update-env
else
  cd "$API_DIR"
  pm2 start pm2.config.cjs
  pm2 save
fi

# 健康检查
sleep 3
for i in 1 2 3 4 5; do
  if curl -fsS http://127.0.0.1:3001/health >/dev/null; then
    echo "API healthy."; break
  fi
  echo "Waiting... ($i/5)"; sleep 2
  if [ $i -eq 5 ]; then
    echo "Health check failed, rolling back..."
    rm -rf "$API_DIR"; mv "$API_DIR_PREV" "$API_DIR"
    pm2 reload smart-cooking-api --update-env
    exit 1
  fi
done

# Web
rsync -a --delete "$RELEASE_DIR/web/" "$WEB_DIR/"

# Nginx
sudo cp "$RELEASE_DIR/nginx/smart-cooking.conf" "$NGINX_SNIPPET"
sudo nginx -t && sudo systemctl reload nginx

# 清理旧 release
cd /opt/smart-cooking/releases
ls -1t | tail -n +$((RELEASES_KEEP + 1)) | xargs -r rm -rf

echo "Apply complete."
