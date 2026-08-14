#!/usr/bin/env node
/**
 * Enforce ADR-002's dependency directions. Contract lives in arch-model.mjs.
 *
 *   npm run arch:check
 *   npm run arch:check -- --graph   print the current import graph and exit 0
 *
 * Decision logic below is pure and unit-tested; only the CLI touches disk.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  ALLOWED,
  COMPOSITION_ROOTS,
  CONTROL_PLANE,
  LAYERS,
  TYPE_ONLY_EXCEPTIONS,
} from "./arch-model.mjs";

/**
 * Extract @opentavi imports from TypeScript source.
 * Returns [{ pkg, typeOnly }]. `import type {…}` and `import { type X }` both
 * count as type-only; a mixed import does not.
 */
export function parseImports(source) {
  const found = new Map();
  const re =
    /import\s+(type\s+)?([\s\S]*?)\s*from\s*["']@opentavi\/([a-z-]+)["']/g;
  for (const m of source.matchAll(re)) {
    const [, typeKeyword, clause, pkg] = m;
    const typeOnly = Boolean(typeKeyword) || allSpecifiersAreTypes(clause);
    // A package imported twice is type-only only if every import of it is.
    found.set(pkg, (found.get(pkg) ?? true) && typeOnly);
  }
  return [...found].map(([pkg, typeOnly]) => ({ pkg, typeOnly }));
}

function allSpecifiersAreTypes(clause) {
  const braced = clause.match(/^\{([\s\S]*)\}$/);
  if (!braced) return false; // default or namespace import carries values
  const specifiers = braced[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return specifiers.length > 0 && specifiers.every((s) => /^type\s/.test(s));
}

/** The one legitimate hole: composition roots wire every layer together. */
export function isCompositionRoot(file, roots = COMPOSITION_ROOTS) {
  return roots.includes(file);
}

/**
 * Check one file's imports against the contract.
 * @param file repo-relative path, e.g. "packages/runtime/src/index.ts"
 * @param owner the workspace it belongs to, e.g. "runtime"
 */
export function checkFile(file, owner, imports, model = {}) {
  const allowed = model.allowed ?? ALLOWED;
  const typeOnly = model.typeOnlyExceptions ?? TYPE_ONLY_EXCEPTIONS;
  const roots = model.compositionRoots ?? COMPOSITION_ROOTS;
  const controlPlane = model.controlPlane ?? CONTROL_PLANE;

  if (isCompositionRoot(file, roots)) return [];

  const problems = [];
  const permitted = allowed[owner] ?? [];

  for (const { pkg, typeOnly: isTypeOnly } of imports) {
    if (pkg === owner || permitted.includes(pkg)) continue;

    const exception = typeOnly.find((e) => e.from === owner && e.to === pkg);
    if (exception) {
      if (isTypeOnly) continue;
      problems.push(
        `${file}：${owner} → ${pkg} 只被允许作为 import type（${exception.why}），这里是值 import`,
      );
      continue;
    }

    problems.push(describe(file, owner, pkg, controlPlane));
  }
  return problems;
}

function describe(file, owner, pkg, controlPlane) {
  const from = LAYERS[owner] ?? "?";
  const to = LAYERS[pkg] ?? "?";
  const head = `${file}：${owner}（${from}）不得 import ${pkg}（${to}）`;

  if (owner === "event-bus") {
    return `${head} —— ADR-002 §8「依赖：无传输、无 UI」。总线一旦认识传输层，远程就无法后挂`;
  }
  if (controlPlane.includes(pkg) && !controlPlane.includes(owner)) {
    return `${head} —— architecture.md 不变量 1：控制面只能订阅总线，不能被下层反向依赖`;
  }
  return `${head} —— 不在 ADR-002 为 ${owner} 声明的「依赖：」里。要加就先改 ADR`;
}

/** Nothing under packages/ may import an app. Invariant 3: Agent 不得 import UI。 */
export function checkAppImports(file, source) {
  if (!file.startsWith("packages/")) return [];
  const problems = [];
  for (const m of source.matchAll(/from\s*["']([^"']+)["']/g)) {
    const specifier = m[1];
    // Both spellings reach the same place: the package name, and a relative
    // path that climbs out of packages/ into apps/.
    const isApp =
      /^@opentavi\/(web|pwa)$/.test(specifier) ||
      /(^|\/)apps\/(web|pwa)(\/|$)/.test(specifier);
    if (isApp) {
      problems.push(
        `${file}：packages/ 不得 import apps/（${specifier}）—— ADR-002「Pi / ACP Agent 不得 import UI」`,
      );
    }
  }
  return problems;
}

/** Every workspace on disk must appear in the contract, or the check has blind spots. */
export function checkModelCoverage(workspaces, allowed = ALLOWED) {
  return workspaces
    .filter((w) => !(w in allowed))
    .map(
      (w) =>
        `arch-model.mjs 没有为 ${w} 声明依赖 —— 新包必须先在 ADR 与模型里登记，否则不受约束`,
    );
}

// ------------------------------------------------------------------------ CLI

/**
 * A workspace is a directory with a package.json — npm's own definition.
 *
 * The first cut treated every directory under packages/ and apps/ as one, and
 * turned main red the moment #71 landed `apps/desktop/electron-builder.yml`:
 * a config file parked ahead of the package that #72 will build. npm did not
 * consider it a workspace and neither should this. The guard still bites the
 * moment that package.json appears, which is when there is a contract to state.
 */
export function isWorkspace(dir) {
  return (
    statSync(dir).isDirectory() && existsSync(path.join(dir, "package.json"))
  );
}

function sourceFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(full);
  }
  return out;
}

function run(root, { graph }) {
  const problems = [];
  const observed = new Map();
  const workspaces = [];

  for (const group of ["packages", "apps"]) {
    const groupDir = path.join(root, group);
    if (!existsSync(groupDir)) continue;
    for (const name of readdirSync(groupDir)) {
      if (!isWorkspace(path.join(groupDir, name))) continue;
      workspaces.push(name);
      // A dependency counts as type-only for the whole workspace only if every
      // file that imports it does so type-only.
      const seen = new Map();
      for (const abs of sourceFiles(path.join(groupDir, name, "src"))) {
        const rel = path.relative(root, abs).split(path.sep).join("/");
        const source = readFileSync(abs, "utf8");
        const imports = parseImports(source);
        for (const i of imports)
          seen.set(i.pkg, (seen.get(i.pkg) ?? true) && i.typeOnly);
        problems.push(...checkFile(rel, name, imports));
        problems.push(...checkAppImports(rel, source));
      }
      observed.set(
        name,
        [...seen]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([pkg, typeOnly]) => (typeOnly ? `${pkg}(type)` : pkg)),
      );
    }
  }

  problems.push(...checkModelCoverage(workspaces));

  if (graph) {
    for (const [name, deps] of observed) {
      console.log(`  ${name.padEnd(12)} → ${deps.join(" ") || "（无）"}`);
    }
    return 0;
  }

  if (problems.length) {
    console.error(`\narch:check 发现 ${problems.length} 处越界：\n`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    console.error(
      "\n依赖方向是 ADR-002 的契约，不是风格偏好。要改方向先改 ADR，别改 scripts/arch-model.mjs。\n",
    );
    return 1;
  }
  console.log(
    `arch:check ok — ${workspaces.length} 个 workspace 的依赖方向符合 ADR-002 / ADR-004`,
  );
  return 0;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]).endsWith("arch-check.mjs");
if (invokedDirectly) {
  const root = path.resolve(path.dirname(process.argv[1]), "..");
  process.exit(run(root, { graph: process.argv.includes("--graph") }));
}
