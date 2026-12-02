import { readdirSync, rmSync } from "node:fs";
import process from "node:process";

const targets = process.argv.slice(2);
const allowed = new Set(["dist", "coverage", "node_modules"]);
if (targets.some((target) => !allowed.has(target))) {
  throw new Error("Unexpected clean target");
}
for (const file of readdirSync(".")) {
  if (file.endsWith(".tsbuildinfo")) targets.push(file);
}
for (const target of targets) {
  rmSync(target, { recursive: true, force: true });
}
