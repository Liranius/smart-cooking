#!/usr/bin/env bash
# Exercise the actual Linux directory exchange and rollback with a fake service and HTTP origin.
set -euo pipefail
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export root
api="$root/opt/smart-cooking/api"
web="$root/var/www/html/smart-cooking"
snippet="$root/etc/nginx/snippets/apps/smart-cooking.conf"
mkdir -p "$api/dist" "$web/assets" "$(dirname "$snippet")"
echo old-api > "$api/dist/main.js"
touch "$api/.env"
echo old-web > "$web/index.html"
echo chunk > "$web/assets/old-hash.js"
echo old-conf > "$snippet"
systemctl() { return 0; }
sudo() { "$@"; }
nginx() { return 0; }
curl() {
  case "${!#}" in
    */login) cat "$root/var/www/html/smart-cooking/index.html" ;;
    */api/health) if [[ -e "$root/reject" ]]; then echo '{"status":"error"}'; else echo '{"status":"ok"}'; fi ;;
    */health) echo '{"status":"ok"}' ;;
    *) return 1 ;;
  esac
}
export -f curl sudo nginx systemctl
apply() {
  local release="$root/$1"
  mkdir -p "$release/api/dist" "$release/web/assets"
  touch "$release/api/.env"
  echo "$1-api" > "$release/api/dist/main.js"
  echo "$1-web" > "$release/web/index.html"
  echo "$1-conf" > "$release/smart-cooking.conf"
  bash infra/deploy/remote-apply.sh "$release" "$1" "$root"
}
apply first
test "$(cat "$api/dist/main.js")" = first-api
test "$(cat "$web/index.html")" = first-web
test "$(cat "$snippet")" = first-conf
test "$(cat "$root/first/api/dist/main.js")" = old-api
test "$(cat "$root/first/.published")" = first
test -f "$web/assets/old-hash.js"
touch "$root/reject"
if apply second; then echo 'Release with failing public health was accepted' >&2; exit 1; fi
test "$(cat "$api/dist/main.js")" = first-api
test "$(cat "$web/index.html")" = first-web
test "$(cat "$snippet")" = first-conf
test ! -e "$root/second/.published"
