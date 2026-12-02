#!/usr/bin/env bash
set -euo pipefail

# Run from an extracted API archive, on the target OS and CPU.
pnpm --filter '@smart-cooking/api...' install --prod --frozen-lockfile
# Keep the entrypoint used by existing PM2 installations across reload and rollback.
mkdir -p dist
printf '%s\n' 'import "../apps/api/dist/main.js";' > dist/main.js
cp apps/api/pm2.config.cjs pm2.config.cjs
