#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ "${RUN_ID:?}" =~ ^[0-9]+$ ]]
: "${SSH_HOST:?}" "${SSH_USER:?}" "${SSH_KNOWN_HOSTS:?}" "${SSH_PRIVATE_KEY:?}"
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
printf '%s\n' "$SSH_PRIVATE_KEY" > "$stage/key"
unset SSH_PRIVATE_KEY
printf '%s\n' "$SSH_KNOWN_HOSTS" > "$stage/known_hosts"
api="repos/${GITHUB_REPOSITORY:?}/actions"
gh api "$api/runs/$RUN_ID/artifacts" > "$stage/artifacts.json"
for name in web-dist api-dist; do
  id=$(jq -er --arg name "$name" '[.artifacts[] | select(.name == $name and (.expired | not))] | select(length == 1) | first.id' "$stage/artifacts.json")
  gh api "$api/artifacts/$id/zip" > "$stage/$name.zip"
done
{ printf '%s\n' "$RUN_ID"; cat "$stage/web-dist.zip" "$stage/api-dist.zip"; } |
  ssh -T -i "$stage/key" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=15 \
    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$stage/known_hosts" -- "$SSH_USER@$SSH_HOST"

url=https://www.liranius.com/smart-cooking
unzip -p "$stage/web-dist.zip" index.html > "$stage/index.html"
curl --retry 2 -fsS "$url/login" | cmp - "$stage/index.html"
curl --retry 2 -fsS "$url/api/health" | jq -e '.status == "ok"'
