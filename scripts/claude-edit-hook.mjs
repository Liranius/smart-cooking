import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";

const root = path.resolve(import.meta.dirname, "..");
const input = JSON.parse(process.env.CLAUDE_TOOL_INPUT || readFileSync(0, "utf8"));
const edited = (input.tool_input ?? input).file_path;
if (edited && process.argv[2] === "protect-env") {
  if (edited.endsWith(".env") || edited.includes(".env.")) {
    console.error("Blocked: .env files must not be edited directly");
    process.exitCode = 2;
  }
} else if (edited && process.argv[2] === "format") {
  const file = path.relative(root, path.resolve(root, edited));
  if (file && !file.startsWith(".." + path.sep) && !path.isAbsolute(file)) {
    const require = createRequire(import.meta.url);
    const manifest = require.resolve("oxfmt/package.json");
    const cli = path.join(path.dirname(manifest), require(manifest).bin.oxfmt);
    const result = spawnSync(
      process.execPath,
      [cli, "--write", "--no-error-on-unmatched-pattern", "--", file],
      {
        cwd: root,
        stdio: "inherit",
      },
    );
    process.exitCode = result.status ?? 1;
  }
}
