import { constants, copyFileSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const files = new Map();
for (const name of ["basic-memory.json", "config.toml", "hooks.json"]) {
  files.set(`.codex/${name}`, `codex/${name}`);
}
for (const name of ["bm-checkpoint", "bm-decide", "bm-orient", "bm-remember", "bm-writing"]) {
  for (const file of ["SKILL.md", "LICENSE", "agents/openai.yaml", "assets/icon.svg"]) {
    files.set(`.agents/skills/${name}/${file}`, `skills/${name}/${file}`);
  }
}
files.set(".agents/skills/project-knowledge/SKILL.md", "skills/project-knowledge/SKILL.md");

// Check the whole set before writing anything. Never follow an existing directory link
// or replace a locally maintained hook, MCP configuration or skill.
function inspect(base, relativePath) {
  let path = base;
  for (const part of relativePath.split("/")) {
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) return false;
    if (stat.isSymbolicLink()) throw new Error(`Refusing to follow a link: ${path}`);
    if (path === join(base, relativePath) ? !stat.isFile() : !stat.isDirectory()) {
      throw new Error(`Unexpected file type: ${path}`);
    }
  }
  return true;
}

function install() {
  const missing = [];
  const conflicts = [];
  for (const [local, template] of files) {
    if (!inspect(import.meta.dirname, template)) throw new Error(`Missing template: ${template}`);
    const source = join(import.meta.dirname, template);
    const target = join(root, local);
    if (!inspect(root, local)) missing.push({ source, target });
    else if (!readFileSync(target).equals(readFileSync(source))) conflicts.push(local);
  }
  if (conflicts.length) {
    throw new Error(
      `Local files differ from tools/knowledge. Review before setup: ${conflicts.join(", ")}`,
    );
  }
  for (const { source, target } of missing) {
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target, constants.COPYFILE_EXCL);
  }
  console.log(
    `Installed ${missing.length} files, kept ${files.size - missing.length} unchanged. See docs/project-knowledge.md for hook review.`,
  );
}

try {
  install();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
