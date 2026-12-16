import { globSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

// Only these prerelease channels are used for the application.
function versionKey(version) {
  const match =
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/.exec(version);
  if (!match || match[0] !== version) throw new Error(`Invalid release version: ${version}`);
  const [, major, minor, patch, channel, serial] = match;
  const rank = channel ? ["alpha", "beta", "rc"].indexOf(channel) : 3;
  const key = [major, minor, patch, rank, serial ?? 0].map(Number);
  if (!key.every(Number.isSafeInteger)) throw new Error("Version component too large");
  return key;
}

function checkIncrease(current, next) {
  const previous = versionKey(current);
  const difference = versionKey(next)
    .map((n, i) => n - previous[i])
    .find((n) => n !== 0);
  if (!difference || difference < 0) throw new Error(`Expected a newer version than ${current}`);
}

function firstSection(text, name) {
  const heading = /^## (.+)$/m.exec(text);
  if (heading?.[1] !== name) throw new Error(`Expected changelog heading: ## ${name}`);
  const rest = text.slice(heading.index + heading[0].length);
  const end = rest.search(/^## /m);
  return {
    body: (end < 0 ? rest : rest.slice(0, end)).trim(),
    rest: end < 0 ? "" : rest.slice(end),
    prefix: text.slice(0, heading.index + heading[0].length),
  };
}

function checkNotes(body) {
  if (!body.split("\n").some((line) => /^- \S/.test(line))) {
    throw new Error("Add at least one changelog item before releasing");
  }
}

export function release(root, command, version) {
  if (!["preview", "prepare", "notes"].includes(command))
    throw new Error("Use preview, prepare or notes");
  versionKey(version);
  const prepare = command !== "notes";
  const read = (path) => readFileSync(join(root, path), "utf8");
  const current = JSON.parse(read("package.json")).version;
  if (prepare) checkIncrease(current, version);
  else if (current !== version) throw new Error("Version does not match package.json");

  const changes = new Map();
  function update(path, pattern, allowed) {
    const text = read(path);
    const matches = [...text.matchAll(pattern)];
    if (matches.length !== 1 || !allowed.includes(matches[0][1])) {
      throw new Error(`Inconsistent version in ${path}`);
    }
    changes.set(
      path,
      text.replace(pattern, (full, old) => full.replace(old, version)),
    );
  }

  const packages = globSync(["apps/*/package.json", "packages/*/package.json"], { cwd: root });
  for (const path of ["package.json", ...packages]) {
    update(path, /^  "version": "([^"]+)"/gm, [current]);
  }
  // Legacy builds displayed the core version without the prerelease suffix.
  const displayed = prepare ? [current, current.split("-")[0]] : [version];
  update(
    "apps/web/src/pages/Settings.tsx",
    /<CardDescription>版本 ([^<]+)<\/CardDescription>/g,
    displayed,
  );
  update("apps/api/src/modules/health/health.controller.ts", /version: "([^"]+)"/g, displayed);

  const log = read("CHANGELOG.md");
  const pending = firstSection(log, "未发布");
  const copies = log.split("\n").filter((line) => line === `## ${version}`).length;
  if (prepare) {
    if (copies) throw new Error("Version already in changelog");
    checkNotes(pending.body);
    if (command === "preview") return pending.body;
    changes.set(
      "CHANGELOG.md",
      `${pending.prefix}\n\n## ${version}\n\n${pending.body}\n${pending.rest ? "\n" + pending.rest : ""}`,
    );
    // Finish all consistency checks before changing any file.
    for (const [path, text] of changes) writeFileSync(join(root, path), text);
    return `Prepared ${version}. Review git diff before committing.`;
  }
  if (copies !== 1) throw new Error("Expected exactly one changelog entry for this version");
  const { body } = firstSection(pending.rest, version);
  checkNotes(body);
  return body;
}

if (import.meta.main) {
  const [command, version, ...extra] = process.argv.slice(2);
  if (!version || extra.length) {
    console.error("Usage: node scripts/release.mjs <preview|prepare|notes> <version>");
    process.exitCode = 1;
  } else {
    try {
      console.log(release(process.cwd(), command, version));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
