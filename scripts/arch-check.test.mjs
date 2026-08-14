import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import {
  checkAppImports,
  checkFile,
  checkModelCoverage,
  isCompositionRoot,
  parseImports,
} from "./arch-check.mjs";
import { ALLOWED, TYPE_ONLY_EXCEPTIONS } from "./arch-model.mjs";

// --------------------------------------------------------------- import parse

test("a value import is not type-only", () => {
  assert.deepEqual(
    parseImports('import { createBus } from "@opentavi/event-bus";'),
    [{ pkg: "event-bus", typeOnly: false }],
  );
});

test("`import type` is type-only", () => {
  assert.deepEqual(
    parseImports('import type { SessionRecord } from "@opentavi/session";'),
    [{ pkg: "session", typeOnly: true }],
  );
});

test("inline `{ type X }` on every specifier is type-only", () => {
  assert.deepEqual(
    parseImports('import { type A, type B } from "@opentavi/session";'),
    [{ pkg: "session", typeOnly: true }],
  );
});

test("a mixed import carries values, so it is not type-only", () => {
  assert.deepEqual(
    parseImports('import { type A, makeB } from "@opentavi/session";'),
    [{ pkg: "session", typeOnly: false }],
  );
});

test("default and namespace imports carry values", () => {
  assert.deepEqual(parseImports('import x from "@opentavi/session";'), [
    { pkg: "session", typeOnly: false },
  ]);
  assert.deepEqual(parseImports('import * as x from "@opentavi/session";'), [
    { pkg: "session", typeOnly: false },
  ]);
});

test("a package imported both ways in one file counts as a value import", () => {
  const source = [
    'import type { A } from "@opentavi/session";',
    'import { makeB } from "@opentavi/session";',
  ].join("\n");
  assert.deepEqual(parseImports(source), [{ pkg: "session", typeOnly: false }]);
});

test("multi-line import clauses are parsed", () => {
  const source =
    'import {\n  createBus,\n  type BusEvent,\n} from "@opentavi/event-bus";';
  assert.deepEqual(parseImports(source), [
    { pkg: "event-bus", typeOnly: false },
  ]);
});

test("non-@opentavi imports are ignored", () => {
  assert.deepEqual(
    parseImports('import { z } from "node:fs";\nimport y from "typescript";'),
    [],
  );
});

// ---------------------------------------------------------------- layer rules

const MODEL = {
  allowed: {
    "event-bus": [],
    permission: ["event-bus"],
    daemon: ["event-bus"],
  },
  typeOnlyExceptions: [{ from: "runtime", to: "session", why: "测试用" }],
  compositionRoots: ["apps/web/src/host.ts"],
  controlPlane: ["daemon"],
};

test("the probe that passed typecheck and lint is now refused", () => {
  // Exactly the violation probed on 2026-08-14: kernel importing the control plane.
  const problems = checkFile(
    "packages/event-bus/src/probe.ts",
    "event-bus",
    [{ pkg: "daemon", typeOnly: false }],
    MODEL,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /无传输、无 UI/);
});

test("an allowed edge passes", () => {
  assert.deepEqual(
    checkFile(
      "packages/permission/src/index.ts",
      "permission",
      [{ pkg: "event-bus", typeOnly: false }],
      MODEL,
    ),
    [],
  );
});

test("importing the control plane from below names the invariant it breaks", () => {
  const problems = checkFile(
    "packages/permission/src/x.ts",
    "permission",
    [{ pkg: "daemon", typeOnly: false }],
    MODEL,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /控制面只能订阅总线/);
});

test("an undeclared edge says to change the ADR, not the model", () => {
  const problems = checkFile(
    "packages/daemon/src/x.ts",
    "daemon",
    [{ pkg: "permission", typeOnly: false }],
    MODEL,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /先改 ADR/);
});

test("a registered reverse edge is allowed as type-only", () => {
  assert.deepEqual(
    checkFile(
      "packages/runtime/src/index.ts",
      "runtime",
      [{ pkg: "session", typeOnly: true }],
      MODEL,
    ),
    [],
  );
});

test("the same reverse edge as a value import is refused", () => {
  const problems = checkFile(
    "packages/runtime/src/index.ts",
    "runtime",
    [{ pkg: "session", typeOnly: false }],
    MODEL,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /只被允许作为 import type/);
});

test("an unregistered reverse edge is refused even as type-only", () => {
  const problems = checkFile(
    "packages/event-bus/src/x.ts",
    "event-bus",
    [{ pkg: "daemon", typeOnly: true }],
    MODEL,
  );
  assert.equal(
    problems.length,
    1,
    "type-only is a concession per edge, not a blanket pass",
  );
});

test("a workspace importing itself is fine", () => {
  assert.deepEqual(
    checkFile(
      "packages/event-bus/src/x.ts",
      "event-bus",
      [{ pkg: "event-bus", typeOnly: false }],
      MODEL,
    ),
    [],
  );
});

// ---------------------------------------------------------- composition roots

test("the composition root may wire every layer", () => {
  assert.ok(isCompositionRoot("apps/web/src/host.ts", MODEL.compositionRoots));
  assert.deepEqual(
    checkFile(
      "apps/web/src/host.ts",
      "web",
      [{ pkg: "daemon", typeOnly: false }],
      MODEL,
    ),
    [],
  );
});

test("the exemption does not leak to its neighbours", () => {
  assert.equal(
    isCompositionRoot("apps/web/src/main.ts", MODEL.compositionRoots),
    false,
  );
  assert.equal(
    checkFile(
      "apps/web/src/main.ts",
      "web",
      [{ pkg: "daemon", typeOnly: false }],
      MODEL,
    ).length,
    1,
  );
});

// ------------------------------------------------------------- app / coverage

test("packages must not import an app, by package name or by path", () => {
  assert.equal(
    checkAppImports("packages/runtime/src/x.ts", 'from "@opentavi/web"').length,
    1,
  );
  assert.equal(
    checkAppImports(
      "packages/runtime/src/x.ts",
      'from "../../apps/web/src/host.js"',
    ).length,
    1,
  );
});

test("an app importing another app is not this rule's business", () => {
  assert.deepEqual(
    checkAppImports("apps/pwa/src/main.ts", 'from "@opentavi/web"'),
    [],
  );
});

test("a workspace missing from the model is reported, so new packages cannot slip in unchecked", () => {
  const problems = checkModelCoverage(
    ["event-bus", "brand-new"],
    MODEL.allowed,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /brand-new/);
});

test("only real workspaces count — a bare directory is not one", async () => {
  // #71 parked apps/desktop/electron-builder.yml ahead of the package #72 will
  // build. The first cut counted that directory as a workspace and turned main
  // red for every agent. npm decides what a workspace is: package.json.
  const { mkdtemp, mkdir, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { spawnSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const archCheck = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "arch-check.mjs",
  );

  const root = await mkdtemp(path.join(tmpdir(), "ot-arch-"));
  await mkdir(path.join(root, "apps", "desktop"), { recursive: true });
  await writeFile(
    path.join(root, "apps/desktop/electron-builder.yml"),
    "appId: x\n",
  );
  await mkdir(path.join(root, "apps", "web", "src"), { recursive: true });
  await writeFile(
    path.join(root, "apps/web/package.json"),
    '{"name":"@opentavi/web"}\n',
  );

  const out = spawnSync(process.execPath, [archCheck, "--graph"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.doesNotMatch(
    out.stdout,
    /desktop/,
    "a config file alone is not a workspace",
  );
  assert.match(out.stdout, /web/, "a directory with package.json is");
});

// ------------------------------------------------------- the real model holds

test("the shipped model covers every real workspace and keeps exceptions few", () => {
  assert.ok(
    ALLOWED["event-bus"].length === 0,
    "the bus must stay dependency-free",
  );
  assert.ok(ALLOWED.workspace.length === 0, "ADR-002 §3：依赖 无");
  assert.ok(TYPE_ONLY_EXCEPTIONS.length <= 2, "反向边越多，分层越名存实亡");
  for (const e of TYPE_ONLY_EXCEPTIONS) {
    assert.ok(e.why?.length > 10, `例外 ${e.from}→${e.to} 必须写明理由`);
  }
});
