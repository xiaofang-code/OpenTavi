import assert from "node:assert/strict";
import test from "node:test";
import {
  changedWorkspaces,
  needsFullRun,
  testGlobs,
  touchesTooling,
  withDependents,
} from "./affected.mjs";

// A miniature of the real shape: bus at the bottom, host at the top.
const GRAPH = {
  "event-bus": [],
  workspace: [],
  permission: ["event-bus"],
  session: ["event-bus", "workspace"],
  runtime: ["event-bus", "permission", "workspace"],
  web: ["event-bus", "permission", "runtime", "session", "workspace"],
};

test("a path inside a workspace names that workspace", () => {
  assert.deepEqual(
    changedWorkspaces([
      "packages/session/src/index.ts",
      "apps/web/src/host.ts",
    ]),
    ["session", "web"],
  );
});

test("paths outside the workspaces name none", () => {
  assert.deepEqual(
    changedWorkspaces(["docs/STATUS.md", "kanban/tasks/001.md", "README.md"]),
    [],
  );
});

test("a workspace directory with no file under it does not count", () => {
  assert.deepEqual(
    changedWorkspaces(["packages/session"]),
    [],
    "needs a trailing path segment",
  );
});

test("dependents are pulled in transitively", () => {
  // Touch the bus and everything above it must be retested.
  assert.deepEqual(withDependents(GRAPH, ["event-bus"]), [
    "event-bus",
    "permission",
    "runtime",
    "session",
    "web",
  ]);
});

test("a leaf drags in only its dependents", () => {
  assert.deepEqual(withDependents(GRAPH, ["runtime"]), ["runtime", "web"]);
});

test("a top-level workspace drags in nothing else", () => {
  assert.deepEqual(withDependents(GRAPH, ["web"]), ["web"]);
});

test("nothing changed means nothing affected", () => {
  assert.deepEqual(withDependents(GRAPH, []), []);
});

test("a dependency cycle terminates instead of looping forever", () => {
  const cyclic = { a: ["b"], b: ["a"], c: [] };
  assert.deepEqual(withDependents(cyclic, ["a"]), ["a", "b"]);
});

test("tooling tests are triggered by scripts/ and by the root package.json", () => {
  assert.equal(touchesTooling(["scripts/merge-verified.mjs"]), true);
  assert.equal(
    touchesTooling(["package.json"]),
    true,
    "the gate shells out to a script defined there",
  );
  assert.equal(touchesTooling(["packages/session/src/index.ts"]), false);
  assert.equal(
    touchesTooling(["packages/session/package.json"]),
    false,
    "only the root one",
  );
});

test("root build config forces a full run", () => {
  for (const f of ["tsconfig.base.json", "biome.json", "package-lock.json"]) {
    assert.equal(needsFullRun([f]), true, f);
  }
  assert.equal(needsFullRun(["packages/session/src/index.ts"]), false);
});

test("globs cover both package and app locations for a name", () => {
  assert.deepEqual(testGlobs(["session"], { tooling: false }), [
    "packages/session/src/*.test.ts",
    "apps/session/src/*.test.ts",
  ]);
});

test("tooling globs are appended only when asked", () => {
  assert.ok(testGlobs([], { tooling: true }).includes("scripts/*.test.mjs"));
  assert.deepEqual(testGlobs([], { tooling: false }), []);
});
