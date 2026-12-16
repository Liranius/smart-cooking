import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { release } from "./release.mjs";

const current = "0.1.0-beta.1";
const next = "0.1.0-beta.2";
const settings = "apps/web/src/pages/Settings.tsx";
const health = "apps/api/src/modules/health/health.controller.ts";
const log = "CHANGELOG.md";
const notes = "### 新增\n\n- 用两菜一汤体验排程。";
const history = "## 0.0.1\n\n- 初始版本。\n";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "smart-cooking-release-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const read = (name) => readFileSync(join(root, name), "utf8");
  const write = (name, content) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  };
  const manifests = [
    "package.json",
    "apps/web/package.json",
    "apps/api/package.json",
    "packages/new/package.json",
  ];
  for (const path of manifests) write(path, JSON.stringify({ version: current }, null, 2) + "\n");
  write(settings, "<CardDescription>版本 0.1.0</CardDescription>");
  write(health, 'version: "0.1.0",');
  write(log, `# 版本记录\n\n## 未发布\n\n${notes}\n\n${history}`);
  const snapshot = () => [...manifests, settings, health, log].map(read);
  return { root, read, write, manifests, snapshot };
}

await test("preview is read only, prepare updates all workspaces and notes exclude older releases", (t) => {
  const { root, read, write, manifests, snapshot } = fixture(t);
  const before = snapshot();
  assert.equal(release(root, "preview", next), notes);
  assert.deepEqual(snapshot(), before);
  release(root, "prepare", next);
  for (const file of manifests) assert.equal(JSON.parse(read(file)).version, next);
  assert.ok(read(settings).includes(next));
  assert.ok(read(health).includes(next));
  assert.ok(read(log).endsWith(history));
  const after = snapshot();
  assert.equal(release(root, "notes", next), notes);
  assert.deepEqual(snapshot(), after);
  assert.throws(() => release(root, "prepare", "0.1.0"), /changelog item/);
  write(log, read(log).replace("## 未发布", "## 未发布\n\n- 修复刷新。"));
  assert.equal(release(root, "notes", next), notes);
  release(root, "prepare", "0.1.0");
  assert.equal(release(root, "notes", "0.1.0"), "- 修复刷新。");
});

await test("reject malformed, repeated or older releases before writing", (t) => {
  const { root, snapshot } = fixture(t);
  const before = snapshot();
  for (const version of [
    "v1.0.0",
    "0.1.0-beta.01",
    "1.2",
    "0.1.0-alpha.9",
    current,
    "0.0.9",
    "1.0.0\n",
    "../1.0.0",
  ]) {
    assert.throws(() => release(root, "prepare", version));
  }
  assert.deepEqual(snapshot(), before);
});

await test("an inconsistent workspace, display version or duplicate heading blocks preparation", (t) => {
  const { root, read, write, snapshot } = fixture(t);
  for (const path of ["packages/new/package.json", settings, health, log]) {
    const original = read(path);
    write(path, path === log ? original + `\n## ${next}\n` : original.replace("0.1.0", "0.0.1"));
    const before = snapshot();
    assert.throws(() => release(root, "prepare", next));
    assert.deepEqual(snapshot(), before);
    write(path, original);
  }
});

await test("do not publish stale notes or mismatched versions", (t) => {
  const { root, read, write } = fixture(t);
  release(root, "prepare", next);
  assert.throws(() => release(root, "notes", "0.1.0"), /package.json/);
  const prepared = read(log);
  write(log, prepared.replace("## " + next, "## 1.0.0\n\n- Later\n\n## " + next));
  assert.throws(() => release(root, "notes", next), /heading/);
  write(log, prepared.replace(notes, ""));
  assert.throws(() => release(root, "notes", next), /changelog item/);
});
