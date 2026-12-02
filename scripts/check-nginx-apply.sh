#!/usr/bin/env bash
set -euo pipefail

fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
export fixture
# Exercise the release script against isolated files without a system service.
sudo() {
  case "$1" in
    nginx) [[ $(cat "$fixture/installed") != invalid ]] ;;
    systemctl) echo reload >> "$fixture/reloads"; [[ $(cat "$fixture/installed") != reload-error ]] ;;
    *) "$@" ;;
  esac
}
export -f sudo
apply() { bash infra/deploy/apply-nginx.sh "$fixture/candidate" "$fixture/installed"; }

echo valid > "$fixture/candidate"
apply
cmp "$fixture/candidate" "$fixture/installed"
echo invalid > "$fixture/candidate"
if apply; then exit 1; fi
[[ $(cat "$fixture/installed") == valid && $(wc -l < "$fixture/reloads") -eq 1 ]]
echo reload-error > "$fixture/candidate"
if apply; then exit 1; fi
[[ $(cat "$fixture/installed") == valid ]]
rm "$fixture/installed"
if apply; then exit 1; fi
[[ ! -e "$fixture/installed" ]]
