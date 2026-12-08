import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

// Root tasks already depend on ^build. A direct pnpm --filter invocation
// bypasses the task graph and needs those same upstream artifacts first.
if (!process.env.TURBO_HASH) {
  const { name } = JSON.parse(readFileSync("package.json", "utf8"));
  const turbo = createRequire(import.meta.url).resolve("turbo");
  const build = spawnSync(process.execPath, [turbo, "run", "build", `--filter=${name}^...`], {
    cwd: resolve(import.meta.dirname, ".."),
    stdio: "inherit",
  });
  if (build.error) throw build.error;
  process.exitCode = build.status ?? 1;
}
