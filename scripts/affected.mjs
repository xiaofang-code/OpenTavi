#!/usr/bin/env node
/**
 * Work out which workspaces a diff can possibly break, for the in-worktree dev loop.
 *
 *   npm run verify:affected            vs main
 *   npm run verify:affected -- <base>  vs another ref
 *   node scripts/affected.mjs --list   print the affected set and exit
 *
 * NOT used by the merge gate. `merge-verified` deliberately runs the full
 * `verify`: its one job is keeping main green, and a wrong affected-set there
 * means silently letting a red commit through. This is for the loop agents run
 * dozens of times per task, where being wrong costs one retry.
 *
 * Decision logic is pure and unit-tested; the CLI does the git and the spawning.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Workspace names touched directly by these repo-relative paths. */
export function changedWorkspaces(files) {
  const names = new Set();
  for (const f of files) {
    const m = f.match(/^(?:packages|apps)\/([^/]+)\//);
    if (m) names.add(m[1]);
  }
  return [...names].sort();
}

/**
 * Everything that must be retested: the changed workspaces plus every workspace
 * that depends on them, transitively. Missing a dependent is how "each worktree
 * green, main red" happens.
 * @param graph { name: [dependencyNames] }
 */
export function withDependents(graph, changed) {
  const affected = new Set(changed);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [name, deps] of Object.entries(graph)) {
      if (affected.has(name)) continue;
      if (deps.some((d) => affected.has(d))) {
        affected.add(name);
        grew = true;
      }
    }
  }
  return [...affected].sort();
}

/**
 * Tooling tests exercise scripts/. They also depend on the root package.json,
 * because the gate shells out to `npm run verify` defined there.
 */
export function touchesTooling(files) {
  return files.some((f) => f.startsWith("scripts/") || f === "package.json");
}

/** Anything outside the workspaces and scripts still has to be checked somehow. */
export function needsFullRun(files) {
  return files.some(
    (f) =>
      f === "tsconfig.base.json" ||
      f === "tsconfig.json" ||
      f === "biome.json" ||
      f === "package-lock.json",
  );
}

/** Test file globs for a set of workspaces, in the order `npm test` uses. */
export function testGlobs(workspaces, { tooling }) {
  const globs = workspaces.flatMap((w) => [
    `packages/${w}/src/*.test.ts`,
    `apps/${w}/src/*.test.ts`,
  ]);
  if (tooling) globs.push("scripts/*.test.mjs");
  return globs;
}

// ------------------------------------------------------------------------ CLI

function workspaceGraph(root) {
  const graph = {};
  for (const group of ["packages", "apps"]) {
    const dir = path.join(root, group);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const pkg = path.join(dir, name, "package.json");
      if (!statSync(path.join(dir, name)).isDirectory() || !existsSync(pkg))
        continue;
      const deps = JSON.parse(readFileSync(pkg, "utf8")).dependencies ?? {};
      graph[name] = Object.keys(deps)
        .filter((d) => d.startsWith("@opentavi/"))
        .map((d) => d.slice("@opentavi/".length));
    }
  }
  return graph;
}

function changedFiles(root, base) {
  const args = ["diff", "--name-only", `${base}...HEAD`];
  const committed = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  const working = spawnSync("git", ["status", "--porcelain"], {
    cwd: root,
    encoding: "utf8",
  });
  const files = new Set();
  if (committed.status === 0)
    for (const f of committed.stdout.split("\n").filter(Boolean)) files.add(f);
  // Uncommitted edits matter too — this runs mid-task, before anything is committed.
  if (working.status === 0) {
    for (const line of working.stdout.split("\n").filter(Boolean))
      files.add(line.slice(3));
  }
  return [...files];
}

/**
 * Invoke the tools directly, never through `npm run`.
 *
 * Measured on Windows: `npm run` costs ~1.2s of startup per call, and `npm exec`
 * additionally hits the registry — a first cut of this script that shelled out
 * per stage took 89s against the full verify's 24s. Going straight to the local
 * binaries removes both costs.
 */
function bin(root, name) {
  return path.join(
    root,
    "node_modules",
    ".bin",
    process.platform === "win32" ? `${name}.cmd` : name,
  );
}

function step(name, command, args, root) {
  const started = Date.now();
  const r = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  console.log(
    `  ${name}: ${r.status === 0 ? "ok" : "FAILED"} (${Date.now() - started}ms)`,
  );
  return r.status === 0;
}

function run(root, { base, listOnly }) {
  const files = changedFiles(root, base);
  const graph = workspaceGraph(root);
  const direct = changedWorkspaces(files);
  const full = needsFullRun(files);
  const affected = full
    ? Object.keys(graph).sort()
    : withDependents(graph, direct);
  const tooling = full || touchesTooling(files);

  console.log(`affected vs ${base}: ${files.length} 个文件改动`);
  if (full) console.log("  根配置改了 → 全量");
  console.log(`  直接改动: ${direct.join(" ") || "（无）"}`);
  console.log(`  含依赖者: ${affected.join(" ") || "（无）"}`);
  console.log(
    `  工具测试: ${tooling ? "跑" : "跳过（scripts/ 与 package.json 未改）"}`,
  );
  if (listOnly) return 0;

  const globs = testGlobs(affected, { tooling });
  const node = process.execPath;
  const smoke = tooling || affected.includes("web");
  // typecheck / lint / arch / docs are global and cheap — only tests get scoped.
  const ok =
    step("typecheck", bin(root, "tsc"), ["-b", "--pretty", "false"], root) &&
    (globs.length === 0 ||
      step("test", bin(root, "tsx"), ["--test", ...globs], root)) &&
    step("lint", bin(root, "biome"), ["check", "."], root) &&
    step(
      "arch:check",
      node,
      [path.join(root, "scripts", "arch-check.mjs")],
      root,
    ) &&
    step(
      "docs:check",
      node,
      [path.join(root, "scripts", "docs-check.mjs")],
      root,
    ) &&
    (!smoke ||
      step(
        "smoke:web",
        node,
        ["--import", "tsx", path.join(root, "scripts", "smoke-web.mjs")],
        root,
      ));

  if (!ok) {
    console.error(
      "\nverify:affected 红了。合流前仍必须跑一次完整 `npm run verify`。\n",
    );
    return 1;
  }
  console.log("\nverify:affected ok —— 这不能代替合流前的完整 verify\n");
  return 0;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]).endsWith("affected.mjs");
if (invokedDirectly) {
  const root = path.resolve(path.dirname(process.argv[1]), "..");
  const args = process.argv.slice(2);
  const base = args.find((a) => !a.startsWith("--")) ?? "main";
  process.exit(run(root, { base, listOnly: args.includes("--list") }));
}
