#!/usr/bin/env bash
set -euo pipefail
release=${1:?prepared release required}
sha=${2:?commit required}
root=${3:-}
api="$root/opt/smart-cooking/api"
web="$root/var/www/html/smart-cooking"
snippet="$root/etc/nginx/snippets/apps/smart-cooking.conf"
tools=$(dirname "$(realpath "$0")")
site=https://www.liranius.com/smart-cooking
origin=(curl --noproxy '*' --resolve www.liranius.com:443:127.0.0.1 --max-time 8 -fsS)
unit=smart-cooking-api.service

# renameat2 swaps even nonempty live and backup directories in a single operation.
exchange() {
  python3 - "$1" "$2" <<'PY'
import ctypes, os, sys
libc = ctypes.CDLL(None, use_errno=True)
if libc.renameat2(-100, os.fsencode(sys.argv[1]), -100, os.fsencode(sys.argv[2]), 2):
    err = ctypes.get_errno()
    raise OSError(err, os.strerror(err))
PY
}

healthy() {
  for _ in {1..20}; do
    if systemctl is-active --quiet "$unit" && curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:3001/health 2>/dev/null |
       python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("status")!="ok")' 2>/dev/null; then return 0; fi
    sleep 1
  done
  return 1
}

api_swapped=false
web_swapped=false
nginx_changed=false
rollback() {
  local status=$?
  trap - EXIT HUP INT TERM
  if [[ $status -ne 0 ]]; then
    set +e
    echo "Activation failed; restoring previous release in $release" >&2
    if "$nginx_changed"; then
      if [[ -f "$release/previous.conf" ]]; then
        bash "$tools/apply-nginx.sh" "$release/previous.conf" "$snippet"
      else
        rm -f -- "$snippet" && nginx -t && systemctl reload nginx
      fi
    fi
    if "$web_swapped"; then exchange "$web" "$release/web"; fi
    if "$api_swapped"; then exchange "$api" "$release/api" && systemctl restart "$unit" && healthy; fi
  fi
  exit "$status"
}

test -s "$release/web/index.html"
test -s "$release/api/dist/main.js"
test -r "$release/api/.env"
# Keep recent fingerprinted chunks available for open tabs during PWA updates.
for path in "$web/assets/"* "$web"/workbox-*.js; do
  [[ -f "$path" && ! -L "$path" ]] || continue
  target="$release/web/${path#"$web/"}"
  if [[ ! -e "$target" && $(find "$path" -mtime -7 -print) ]]; then cp -p -- "$path" "$target"; fi
done

if [[ -f "$snippet" ]]; then cp -p -- "$snippet" "$release/previous.conf"; fi
touch "$release/.activating"
trap rollback EXIT
trap 'exit 1' HUP INT TERM
exchange "$api" "$release/api"
api_swapped=true
systemctl restart "$unit"
healthy
exchange "$web" "$release/web"
web_swapped=true
if ! cmp -s "$snippet" "$release/smart-cooking.conf"; then
  bash "$tools/apply-nginx.sh" "$release/smart-cooking.conf" "$snippet"
  nginx_changed=true
fi
"${origin[@]}" "$site/login" | cmp - "$web/index.html"
"${origin[@]}" "$site/api/health" | python3 -c 'import json,sys; sys.exit(json.load(sys.stdin).get("status")!="ok")'
printf '%s\n' "$sha" > "$release/.published"
rm -- "$release/.activating"
trap - EXIT HUP INT TERM
