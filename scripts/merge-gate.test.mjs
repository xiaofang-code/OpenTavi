import assert from "node:assert/strict";
import test from "node:test";
import { classifyDirty, needsDocsWarning, statusPath } from "./merge-gate.mjs";

// `git status --porcelain` is XY<space>path: X = index, Y = worktree, ?? = untracked.
const UNSTAGED_CARD = " M kanban/tasks/060-c7.md";
const UNTRACKED_CARD = "?? kanban/tasks/062-d2.md";
const STAGED_CARD = "M  kanban/tasks/060-c7.md";
const UNSTAGED_CODE = " M packages/runtime/src/index.ts";
const UNTRACKED_CODE = "?? packages/runtime/src/new.ts";
const STAGED_CODE = "A  packages/runtime/src/new.ts";

test("statusPath strips the two status columns and the space", () => {
  assert.equal(statusPath(UNSTAGED_CARD), "kanban/tasks/060-c7.md");
  assert.equal(statusPath(UNTRACKED_CARD), "kanban/tasks/062-d2.md");
});

test("other agents' unstaged board writes do not block the gate", () => {
  const { staged, codeDirty, boardDirty } = classifyDirty(
    `${UNSTAGED_CARD}\n${UNTRACKED_CARD}`,
  );
  assert.deepEqual(staged, []);
  assert.deepEqual(codeDirty, []);
  assert.equal(boardDirty.length, 2);
});

test("staged files are fatal even under kanban/", () => {
  const { staged, boardDirty } = classifyDirty(STAGED_CARD);
  assert.equal(
    staged.length,
    1,
    "the index is what rides into the merge commit",
  );
  assert.deepEqual(
    boardDirty,
    [],
    "a staged card is not an exempt board write",
  );
});

test("staged code is fatal", () => {
  const { staged, codeDirty } = classifyDirty(STAGED_CODE);
  assert.equal(staged.length, 1);
  assert.deepEqual(codeDirty, [], "counted once, as staged");
});

test("dirty code outside kanban/ is fatal, staged or not", () => {
  for (const line of [UNSTAGED_CODE, UNTRACKED_CODE]) {
    const { codeDirty } = classifyDirty(line);
    assert.equal(codeDirty.length, 1, line);
  }
});

test("a clean tree classifies as nothing at all", () => {
  const { staged, codeDirty, boardDirty } = classifyDirty("");
  assert.deepEqual([staged, codeDirty, boardDirty], [[], [], []]);
});

test("mixed tree: board writes pass, code dirt still fails", () => {
  const { staged, codeDirty, boardDirty } = classifyDirty(
    [UNSTAGED_CARD, UNTRACKED_CARD, UNSTAGED_CODE].join("\n"),
  );
  assert.deepEqual(staged, []);
  assert.equal(boardDirty.length, 2);
  assert.equal(
    codeDirty.length,
    1,
    "one dirty source file is still enough to refuse",
  );
});

test("docs warning fires when code moved but docs did not", () => {
  assert.equal(needsDocsWarning(["packages/runtime/src/index.ts"]), true);
  assert.equal(needsDocsWarning(["apps/web/src/host.ts"]), true);
});

test("docs warning stays quiet when docs moved too", () => {
  assert.equal(
    needsDocsWarning([
      "packages/runtime/src/index.ts",
      "docs/adr/002-modules.md",
    ]),
    false,
  );
});

test("docs warning stays quiet for branches that touch no code", () => {
  assert.equal(needsDocsWarning([]), false);
  assert.equal(
    needsDocsWarning(["scripts/merge-verified.mjs", "AGENTS.md"]),
    false,
  );
  assert.equal(needsDocsWarning(["kanban/tasks/062-d2.md"]), false);
});
