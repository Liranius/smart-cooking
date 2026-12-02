#!/usr/bin/env bash
set -euo pipefail

# Place the fixture inside the actual browser TS project so type-aware rules see it.
probe=$(mktemp -d apps/web/src/lint-probe-XXXXXX)
trap 'rm -rf "$probe"' EXIT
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
