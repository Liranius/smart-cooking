#!/usr/bin/env bash
set -euo pipefail

incompatible_bin=${1:?pass the directory containing the incompatible Node binary}
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
cat > "$fixture/marker.cjs" <<'JS'
const fs = require("node:fs");
const path = require("node:path");
fs.writeFileSync(path.join(__dirname, "executed"), process.version);
JS

expect_rejection() {
  if "$@" > "$fixture/probe.log" 2>&1; then
    echo "Unexpected success with incompatible Node: $*" >&2
    exit 1
  fi
  grep -Eq 'BAD_RUNTIME_VERSION|UNSUPPORTED_ENGINE' "$fixture/probe.log" || { cat "$fixture/probe.log"; exit 1; }
}

node --input-type=module -e '
  import { readFileSync } from "node:fs";
  const { engines, devEngines } = JSON.parse(readFileSync("package.json", "utf8"));
  if (engines.node !== devEngines.runtime.version) throw new Error("Node ranges differ");
'
(
  export PATH="$incompatible_bin:$PATH"
  echo "Verifying rejection with Node $(node --version)"
  expect_rejection pnpm install --frozen-lockfile
  expect_rejection pnpm run format:check
  expect_rejection pnpm exec node "$fixture/marker.cjs"
  [[ ! -e "$fixture/executed" ]]
)
echo "Verifying recovery with Node $(node --version)"
pnpm install --frozen-lockfile
pnpm run format:check
pnpm exec node "$fixture/marker.cjs"
[[ $(cat "$fixture/executed") == "$(node --version)" ]]
