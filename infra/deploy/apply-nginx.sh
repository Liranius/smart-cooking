#!/usr/bin/env bash
set -euo pipefail

candidate=${1:?candidate snippet required}
destination=${2:?installed snippet path required}
backup=$(mktemp -d)
trap 'rm -rf "$backup"' EXIT

if [[ -f "$destination" ]]; then
  cp "$destination" "$backup/previous"
fi
sudo cp "$candidate" "$destination"
if sudo nginx -t && sudo systemctl reload nginx; then
  exit 0
fi

if [[ -f "$backup/previous" ]]; then
  sudo cp "$backup/previous" "$destination"
else
  sudo rm -f "$destination"
fi
echo "Nginx verification or reload failed; restored previous configuration." >&2
exit 1
