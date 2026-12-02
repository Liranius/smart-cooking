#!/usr/bin/env bash
set -euo pipefail

root=$(pwd -P)
temp_parent=$(cd "${TMPDIR:-/tmp}" && pwd -P)
fixture=$(mktemp -d "$temp_parent/smart-cooking-hooks.XXXXXXXX")
cleanup() {
  cd "$root"
  [[ "$(dirname "$fixture")" == "$temp_parent" && "$(basename "$fixture")" == smart-cooking-hooks.* ]] || return 1
  rm -rf -- "$fixture"
}
trap cleanup EXIT

format=$(git rev-parse --show-object-format)
git archive HEAD | tar -x -C "$fixture"
cd "$fixture"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
git init -q --object-format="$format"
git config user.name 'Hook acceptance'
git config user.email 'hooks@example.invalid'
cp "$root"/{lefthook.yml,commitlint.config.mjs,stylelint.config.mjs,.oxlintrc.json,.oxfmtrc.json} .
git add .
git -c core.hooksPath=/dev/null commit -qm 'test: seed the hook fixture'
pnpm install --frozen-lockfile --offline
pnpm hooks:install

mkdir -p apps/web/src
css='apps/web/src/partial change.css'
cat > "$css" <<'CSS'
.first {
  color: red;
}

.middle {
  color: green;
}

.last {
  color: black;
}
CSS
git add -- "$css"
git commit -qm 'test: add the css fixture'
sed -i 's/color: red;/color:#aabbcc;/' "$css"
git add -- "$css"
sed -i 's/color: black;/color: blue;/' "$css"
# Unrelated unstaged source must not be compiled by a staged TypeScript hook.
mkdir -p packages/shared-types/src
echo 'export const broken: = 1' > packages/shared-types/src/unstaged.ts
echo 'export const answer=42' > apps/web/src/staged.ts
git add apps/web/src/staged.ts
git commit -qm 'test: format only staged changes'
git show "HEAD:$css" | grep -Fq 'color: #abc;'
git show "HEAD:$css" | grep -Fq 'color: black;'
grep -Fq 'color: blue;' "$css"
git show HEAD:apps/web/src/staged.ts | grep -Fq 'answer = 42;'
git diff --cached --exit-code

sed -i 's/color: blue;/unknown-spelling: blue;/' "$css"
git add -- "$css"
if git commit -qm 'test: reject invalid css' > hook.log 2>&1; then exit 1; fi
grep -Fq 'property-no-unknown' hook.log || { cat hook.log; exit 1; }
git restore --source=HEAD --staged --worktree -- "$css"
git mv "$css" apps/web/src/renamed.css
git commit -qm 'test: rename the css fixture'
git rm -q apps/web/src/renamed.css
git commit -qm 'test: remove the css fixture'
if git commit --allow-empty -qm 'invalid title' > hook.log 2>&1; then exit 1; fi
grep -Fq 'type-empty' hook.log || { cat hook.log; exit 1; }
