#!/usr/bin/env bash
# Run from the repository root. No private env file or live model is needed.
set -euo pipefail
umask 077
export COMPOSE_FILE=infra/self-host/compose.yaml
export SMART_COOKING_PORT="${1:-18080}"
envfile=$(mktemp)
export SMART_COOKING_ENV_FILE="$envfile"
export COMPOSE_PROJECT_NAME="smart-cooking-check-$(basename "$envfile" | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9')"
cleanup() {
  docker compose down
  rm -f -- "$envfile"
}
trap cleanup EXIT

# Same disposable credentials as the Chromium suite. Dollar signs must survive Compose.
cat > "$envfile" <<'ENV'
OWNER_USERNAME=browser-test
OWNER_PASSWORD_HASH=$argon2id$v=19$m=65536,t=3,p=4$UIG8pmbSGZC6vEFOog4rrg$JT4/qeNbI0y3xjif5oZytxewA7dFA1s5lK+rN+Mb96A
JWT_SECRET=local-container-test-only
DEEPSEEK_API_KEY=unused-in-container-tests
ENV

docker compose config --quiet
docker compose up --build --wait --wait-timeout 120
site="http://127.0.0.1:$SMART_COOKING_PORT/smart-cooking"
request() { curl --noproxy '*' --max-time 15 -fsS "$@"; }
request "$site/login" | grep -q '/smart-cooking/assets/'
request "$site/today" | cmp - <(request "$site/login")
request -I "$site/today" | grep -iq '^Cross-Origin-Opener-Policy: same-origin'
request -I "$site/today" | grep -iq '^Cross-Origin-Embedder-Policy: require-corp'
request "$site/api/health" | grep -q '"status":"ok"'
request "$site/api/auth/login" -H 'Content-Type: application/json' \
  --data '{"username":"browser-test","password":"local-e2e-password"}' | grep -q '"username":"browser-test"'
echo 'Self-hosted SPA, isolation headers, API and login passed.'
