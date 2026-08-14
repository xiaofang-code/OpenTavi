import assert from "node:assert/strict";
import test from "node:test";
import { interestingLines, toAnnotations } from "./ci-run.mjs";

test("node:test TAP failures are picked out of the noise", () => {
  const out = [
    "TAP version 13",
    "ok 1 - fine",
    "not ok 2 - a branch whose verify fails is aborted",
    "  ---",
    "  duration_ms: 12",
    "ok 3 - also fine",
  ].join("\n");
  assert.deepEqual(interestingLines(out), [
    "not ok 2 - a branch whose verify fails is aborted",
  ]);
});

test("spec-reporter failures and assertion errors are both caught", () => {
  const out = [
    "✔ good one",
    "✖ bad one (3ms)",
    "  AssertionError [ERR_ASSERTION]: 1 !== 2",
  ].join("\n");
  const lines = interestingLines(out);
  assert.equal(lines.length, 2);
  assert.match(lines[0], /✖ bad one/);
  assert.match(lines[1], /AssertionError/);
});

test("tsc diagnostics are caught", () => {
  const out =
    "packages/runtime/src/index.ts(3,36): error TS2307: Cannot find module '@opentavi/memory'";
  assert.equal(interestingLines(out).length, 1);
});

test("our own check output is caught", () => {
  const out = "  ✗ arch-model.mjs 没有为 desktop 声明依赖";
  assert.deepEqual(interestingLines(out), [out]);
});

test("platform-shaped failures are caught", () => {
  for (const line of [
    "Error: ENOENT: no such file or directory, open '/x'",
    "Error: listen EADDRINUSE: address already in use",
    "Cannot find module '@opentavi/ghost'",
  ]) {
    assert.equal(interestingLines(line).length, 1, line);
  }
});

test("unrecognised failure shapes fall back to the tail rather than reporting nothing", () => {
  const out = Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n");
  const lines = interestingLines(out, 5);
  assert.equal(lines.length, 5);
  assert.equal(lines[4], "line 49", "the tail is where the failure usually is");
});

test("blank lines never become annotations", () => {
  assert.deepEqual(interestingLines("\n\n   \n"), []);
});

test("the limit is respected", () => {
  const out = Array.from({ length: 100 }, (_, i) => `not ok ${i} - x`).join(
    "\n",
  );
  assert.equal(interestingLines(out, 7).length, 7);
});

test("annotations carry the stage name and stay on one line", () => {
  const [a] = toAnnotations(["boom\nsecond line"], "test");
  assert.match(a, /^::error title=test::/);
  assert.doesNotMatch(a, /\n/, "a raw newline would truncate the annotation");
  assert.match(a, /%0A/);
});
