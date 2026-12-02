#!/usr/bin/env bash
set -euo pipefail

incompatible_bin=${1:?pass the directory containing the incompatible Node binary}
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
node --input-type=module - "$fixture" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const { packageManager, engines, devEngines } = JSON.parse(readFileSync("package.json", "utf8"));
if (engines.node !== devEngines.runtime.version) throw new Error("Node ranges differ");
writeFileSync(join(process.argv[2], "package.json"), JSON.stringify({
  name: "runtime-probe", private: true, packageManager, engines, devEngines,
  scripts: { probe: "node marker.cjs" },
}));
writeFileSync(join(process.argv[2], "marker.cjs"), 'require("node:fs").writeFileSync("executed", process.version)');
JS
cd "$fixture"
(
  export PATH="$incompatible_bin:$PATH"
  echo "Verifying rejection with Node $(node --version)"
  for command in 'install --offline' 'run probe' 'exec node marker.cjs'; do
    if pnpm $command > probe.log 2>&1; then
      echo "Unexpected success with incompatible Node: pnpm $command" >&2
      exit 1
    fi
    grep -Eq 'BAD_RUNTIME_VERSION|UNSUPPORTED_ENGINE' probe.log || { cat probe.log; exit 1; }
    [[ ! -e executed ]]
  done
)
echo "Verifying recovery with Node $(node --version)"
pnpm install --offline
pnpm run probe
[[ $(cat executed) == "$(node --version)" ]]
rm executed
pnpm exec node marker.cjs
[[ $(cat executed) == "$(node --version)" ]]
