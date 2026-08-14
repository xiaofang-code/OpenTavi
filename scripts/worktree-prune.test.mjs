import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const prune = path.join(here, "worktree-prune.mjs");

function git(cwd, args) {
  const result = spawnSync(
    "git",
    ["-c", "user.email=wt@test", "-c", "user.name=WT", ...args],
    {
      cwd,
      encoding: "utf8",
    },
  );
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")}\n${result.stderr}\n${result.stdout}`,
    );
  }
  return result.stdout.trim();
}

/**
 * Identity goes in the repo's own config, not just on this file's git calls:
 * worktree-prune runs as a separate process and `git branch -d` / `git worktree`
 * inherit config from the repo, not from us. CI runners have no global identity
 * (#77).
 */
function initRepo(dir) {
  git(dir, ["init", "-b", "main", "-q"]);
  git(dir, ["config", "user.email", "wt@test"]);
  git(dir, ["config", "user.name", "WT"]);
}

function runPrune(cwd, args = []) {
  return spawnSync(process.execPath, [prune, ...args], {
    cwd,
    encoding: "utf8",
  });
}

/** Repo on main with one merged task branch checked out in a worktree. */
async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), "ot-wt-"));
  const home = path.join(root, "repo");
  await mkdir(home);
  initRepo(home);
  await writeFile(path.join(home, "a.txt"), "base\n");
  git(home, ["add", "."]);
  git(home, ["commit", "-m", "base"]);

  const wt = path.join(root, ".opentavi-wt", "9-demo");
  git(home, ["worktree", "add", wt, "-b", "task/9-demo"]);
  await writeFile(path.join(wt, "a.txt"), "changed\n");
  git(wt, ["add", "."]);
  git(wt, ["commit", "-m", "work"]);
  git(home, ["merge", "--no-ff", "-m", "merge", "task/9-demo"]);

  return { root, home, wt };
}

test("reclaims a clean merged worktree and deletes the branch", async () => {
  const { home, wt } = await fixture();
  assert.ok(existsSync(wt));

  const r = runPrune(home, ["task/9-demo"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(existsSync(wt), false, "worktree directory should be gone");
  assert.doesNotMatch(git(home, ["branch", "--list"]), /task\/9-demo/);
});

test("refuses to delete a worktree with uncommitted changes", async () => {
  const { home, wt } = await fixture();
  await writeFile(path.join(wt, "scratch.txt"), "unsaved work\n");

  const r = runPrune(home, ["task/9-demo"]);
  assert.notEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, /uncommitted changes/);
  assert.ok(
    existsSync(path.join(wt, "scratch.txt")),
    "unsaved work must survive",
  );
});

test("keeps a worktree whose branch has unmerged commits", async () => {
  const { root, home } = await fixture();
  const wt2 = path.join(root, ".opentavi-wt", "10-ahead");
  git(home, ["worktree", "add", wt2, "-b", "task/10-ahead"]);
  await writeFile(path.join(wt2, "b.txt"), "ahead\n");
  git(wt2, ["add", "."]);
  git(wt2, ["commit", "-m", "not merged yet"]);

  const r = runPrune(home);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(existsSync(wt2), "unmerged work must survive a sweep");
  assert.match(r.stdout, /unmerged commits/);
});

test("dry run reports without deleting", async () => {
  const { home, wt } = await fixture();
  const r = runPrune(home, ["--dry-run"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /would remove/);
  assert.ok(existsSync(wt), "--dry-run must not touch the disk");
});

test("sweeps a stale directory git no longer tracks", async () => {
  const { root, home, wt } = await fixture();
  // Reproduce the real failure: git deregisters the worktree but the directory
  // survives because untracked files (node_modules) are not git's to delete.
  await mkdir(path.join(wt, "node_modules"), { recursive: true });
  await writeFile(path.join(wt, "node_modules", "keep.txt"), "untracked\n");
  git(home, ["worktree", "remove", "--force", wt]);
  const husk = path.join(root, ".opentavi-wt", "9-demo");
  if (!existsSync(husk)) return; // git managed a full delete here; nothing to sweep

  const r = runPrune(home);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(existsSync(husk), false, "stale husk should be swept");
});
