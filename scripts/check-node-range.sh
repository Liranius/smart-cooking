#!/usr/bin/env bash
set -euo pipefail

fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
node --input-type=module - "$fixture" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const { packageManager, engines, devEngines } = JSON.parse(readFileSync("package.json", "utf8"));
if (engines.node !== devEngines.runtime.version) throw new Error("Node ranges differ");
const incompatible = ">" + process.versions.node;
writeFileSync(join(process.argv[2], "package.json"), JSON.stringify({
  name: "runtime-probe", private: true, packageManager,
  engines: { ...engines, node: incompatible },
  devEngines: { runtime: { ...devEngines.runtime, version: incompatible } },
  scripts: { probe: "node -v" },
}));
JS
cd "$fixture"
for command in 'install --offline' 'run probe' 'exec node -v'; do
  if pnpm $command > probe.log 2>&1; then
    echo "Unexpected success with incompatible Node: pnpm $command" >&2
    exit 1
  fi
  grep -Eq 'BAD_RUNTIME_VERSION|UNSUPPORTED_ENGINE' probe.log || { cat probe.log; exit 1; }
done
