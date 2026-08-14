import assert from "node:assert/strict";
import { resolve, sep } from "node:path";
import { test } from "node:test";
import {
  CLONE_DEPTH,
  DEFAULT_REFS_DIR,
  FORBIDDEN,
  REPO_ROOT,
  REPOS,
  selectedRepos,
  selectTiers,
} from "./clone-refs.mjs";

test("refs live next to the repo, never inside it", () => {
  assert.equal(DEFAULT_REFS_DIR, resolve(REPO_ROOT, "..", "opentavi-refs"));
  assert.equal(DEFAULT_REFS_DIR.startsWith(REPO_ROOT + sep), false);
  assert.equal(CLONE_DEPTH, 50);
});

test("default command is the five P0 repos and never agent-kanban", () => {
  const names = selectedRepos([]).map((r) => r.name);
  assert.deepEqual(names, [
    "pi",
    "Proma",
    "agent-client-protocol",
    "OpenHands",
    "happy",
  ]);
  assert.equal(REPOS.p0.length, 5);
  const urls = [...REPOS.p0, ...REPOS.p1, ...REPOS.p2]
    .map((r) => r.url)
    .join(" ");
  for (const banned of FORBIDDEN) {
    assert.equal(urls.includes(banned), false);
  }
});

test("--all includes p1 and p2; p0 is always on", () => {
  assert.deepEqual(selectTiers([]), ["p0"]);
  assert.ok(selectTiers(["--p1"]).includes("p1"));
  assert.equal(selectedRepos(["--all"]).length, 10);
});
