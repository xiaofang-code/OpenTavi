#!/usr/bin/env node
/**
 * Merge a task branch into main only if `npm run verify` passes on the result.
 * Usage (from board home, on main, clean tree):
 *   npm run merge-verified -- task/<id>-…
 */
import { spawnSync } from "node:child_process";
import {
  classifyDirty,
  DOCS_WARNING,
  needsDocsWarning,
} from "./merge-gate.mjs";
import { reclaim } from "./worktree-prune.mjs";

function git(args, opts = {}) {
  const result = spawnSync("git", args, {
    encoding: "utf8",
    ...opts,
  });
  return result;
}

function fail(message, code = 2) {
  console.error(message);
  process.exit(code);
}

const branch = process.argv[2];
if (!branch) {
  fail("usage: npm run merge-verified -- <branch>");
}

const current = git(["branch", "--show-current"]);
if (current.status !== 0) fail(current.stderr || "git branch failed");
if (current.stdout.trim() !== "main") {
  fail(
    `merge-verified must run on main (currently ${current.stdout.trim() || "detached"})`,
  );
}

const dirty = git(["status", "--porcelain"]);
if (dirty.status !== 0) fail(dirty.stderr || "git status failed");

// Decision logic lives in merge-gate.mjs (pure, directly unit-tested).
const { staged, codeDirty, boardDirty } = classifyDirty(dirty.stdout);
if (staged.length) {
  fail(
    `staged changes would be swept into the merge commit; commit or reset them first:\n${staged
      .map((l) => `  ${l}`)
      .join("\n")}`,
  );
}
if (codeDirty.length) {
  fail(
    `working tree dirty outside kanban/; commit or stash before merge-verified:\n${codeDirty
      .map((l) => `  ${l}`)
      .join("\n")}`,
  );
}
if (boardDirty.length) {
  console.log(
    `  note: ignoring ${boardDirty.length} unstaged kanban/ file(s) — other agents' live board state`,
  );
}

const hasBranch = git(["rev-parse", "--verify", branch]);
if (hasBranch.status !== 0) fail(`unknown branch: ${branch}`);

const behind = git(["rev-list", "--count", `${branch}..main`]);
if (behind.status !== 0) fail(behind.stderr || "rev-list failed");
const behindCount = Number(behind.stdout.trim());
if (behindCount > 0) {
  fail(
    `${branch} is ${behindCount} commit(s) behind main.\n` +
      "In the task worktree: git rebase main && npm run verify\n" +
      "Then retry merge-verified. This is how we avoid each-worktree-green / main-red.",
  );
}

// Knowledge-sedimentation check (AGENTS.md). Warns, never blocks: merge-verified runs
// unattended in agent windows, so a prompt would hang and a hard reject would strand work.
const changed = git(["diff", "--name-only", `main...${branch}`]);
if (
  changed.status === 0 &&
  needsDocsWarning(changed.stdout.split("\n").filter(Boolean))
) {
  console.warn(DOCS_WARNING);
}

const merge = git(["merge", "--no-ff", "--no-commit", branch], {
  stdio: "inherit",
});
if (merge.status !== 0) {
  git(["merge", "--abort"], { stdio: "inherit" });
  fail(`merge of ${branch} failed; aborted`, merge.status ?? 1);
}

const verify = spawnSync("npm", ["run", "verify"], {
  stdio: "inherit",
  shell: true,
});
if (verify.status !== 0) {
  git(["merge", "--abort"], { stdio: "inherit" });
  fail(
    `verify failed after merging ${branch}; not on main. Fix in the worktree and retry.`,
    verify.status ?? 1,
  );
}

const commit = git(["commit", "-m", `merge: ${branch} (verified)`], {
  stdio: "inherit",
});
if (commit.status !== 0) {
  // Abort, do not just exit. Board home is shared: a staged merge left sitting
  // in the index is the #62 hazard — another agent's `chore(board)` commit
  // swept one up and it reached main without ever passing the gate. The known
  // trigger is a missing committer identity (#77), but any commit failure
  // leaves the same booby trap.
  git(["merge", "--abort"], { stdio: "inherit" });
  fail(
    "verified merge commit failed; merge aborted so nothing is left staged in board home",
    commit.status ?? 1,
  );
}
console.log(`merged ${branch} onto main after verify`);

// Reclaim is mandatory (AGENTS.md). Never fatal — the merge already landed, and a
// locked directory must not turn a green merge into a red exit code.
const reclaimed = reclaim(branch);
for (const note of reclaimed.notes) console.log(`  ${note}`);
if (!reclaimed.ok)
  console.warn("  run `npm run wt:prune` once the directory is free");

console.log(
  "next: update docs/STATUS.md (阶段 / 健康度 / 下一步), then `npm run status:board`",
);
