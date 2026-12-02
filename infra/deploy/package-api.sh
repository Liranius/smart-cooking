#!/usr/bin/env bash
set -euo pipefail

# Keep the workspace paths used by the frozen lockfile. Only ship release inputs.
tar -czf "${1:?output archive required}" \
  package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc \
  apps/api/{dist,package.json,pm2.config.cjs} \
  packages/{shared-types,recipe-schema}/{dist,package.json} \
  packages/eslint-config/package.json infra/deploy/prepare-api.sh
