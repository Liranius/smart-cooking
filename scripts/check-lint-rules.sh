#!/usr/bin/env bash
set -euo pipefail

# Place the fixture inside the actual browser TS project so type-aware rules see it.
probe=$(mktemp -d apps/web/src/lint-probe-XXXXXX)
trap 'rm -rf "$probe"' EXIT

# Keep plain TS independent so a TSX diagnostic cannot hide a broken file glob.
plain="$probe/plain.ts"
echo 'export function run() { Promise.resolve(); }' > "$plain"
if pnpm exec oxlint --type-aware --format unix "$plain" > "$probe/plain.log" 2>&1; then
  echo "Oxlint accepted a floating Promise in plain TypeScript" >&2
  exit 1
fi
if [[ $(grep -Ec 'plain\.ts:1:.*no-floating-promises' "$probe/plain.log") != 1 ]]; then
  cat "$probe/plain.log" >&2
  exit 1
fi
echo 'export function run() { return Promise.resolve(); }' > "$plain"
pnpm exec oxlint --type-aware "$plain"

cat > "$probe/invalid.tsx" <<'TS'
import { useEffect, useState } from "react";
import fs from "node:fs";
export function Probe({ active }: { active: boolean }) {
  if (active) useState(0);
  useEffect(() => { console.log(active); }, []);
  Promise.resolve();
  return <div>{process.pid + fs.constants.F_OK}</div>;
}
TS
if pnpm exec oxlint --type-aware "$probe/invalid.tsx" > "$probe/diagnostics" 2>&1; then
  echo "Oxlint accepted invalid browser code" >&2
  exit 1
fi
for rule in 'rules-of-hooks' 'exhaustive-deps' 'no-floating-promises' 'no-nodejs-modules' 'no-restricted-globals'; do
  grep -Fq "$rule" "$probe/diagnostics" || { cat "$probe/diagnostics"; exit 1; }
done
