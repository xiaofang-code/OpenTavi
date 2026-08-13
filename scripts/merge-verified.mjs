#!/usr/bin/env node
/**
 * Merge a task branch into main only if `npm run verify` passes on the result.
 * Usage (from board home, on main, clean tree):
 *   npm run merge-verified -- task/<id>-…
 */
import { spawnSync } from "node:child_process";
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
  fail(`merge-verified must run on main (currently ${current.stdout.trim() || "detached"})`);
}

const dirty = git(["status", "--porcelain"]);
if (dirty.status !== 0) fail(dirty.stderr || "git status failed");

// The clean-tree rule exists so that stray work never rides into the merge commit.
// Two refinements, both required to make the gate usable with concurrent agents:
//
//  1. STAGED changes are the actual hazard. `merge --no-commit` stages its result and
//     the follow-up `git commit` commits the whole index, so anything already staged
//     gets swept in. Always fatal.
//  2. `kanban/**` is exempt when merely unstaged/untracked. kanban-md writes board
//     state into board home continuously and does not commit it, so with several
//     agents running the board is never clean — and a gate that can never pass is a
//     gate that gets bypassed. Unstaged files are not in the index, so they cannot
//     enter the merge commit; and if the merge itself would clobber one, git refuses
//     on its own. (Hit live during #62: two other agents' cards were dirty.)
const entries = dirty.stdout.split("\n").filter(Boolean);
const pathOf = (line) => line.slice(3);
const staged = entries.filter((l) => l[0] !== " " && l[0] !== "?");
if (staged.length) {
  fail(
    `staged changes would be swept into the merge commit; commit or reset them first:\n${staged
      .map((l) => `  ${l}`)
      .join("\n")}`,
  );
}
const codeDirty = entries.filter((l) => !pathOf(l).startsWith("kanban/"));
if (codeDirty.length) {
  fail(
    `working tree dirty outside kanban/; commit or stash before merge-verified:\n${codeDirty
      .map((l) => `  ${l}`)
      .join("\n")}`,
  );
}
const boardDirty = entries.length - codeDirty.length;
if (boardDirty > 0) {
  console.log(`  note: ignoring ${boardDirty} unstaged kanban/ file(s) — other agents' live board state`);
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
if (changed.status === 0) {
  const files = changed.stdout.split("\n").filter(Boolean);
  const touchedCode = files.some((f) => f.startsWith("packages/") || f.startsWith("apps/"));
  const touchedDocs = files.some((f) => f.startsWith("docs/"));
  if (touchedCode && !touchedDocs) {
    console.warn(
      [
        "",
        "  ⚠ 知识沉淀检查：本分支改了 packages/ 或 apps/，但没有动 docs/。",
        "    合流不受阻，但请确认：",
        "      · 卡里的设计推理是否已搬进 docs/（AGENTS.md「知识沉淀」第 2 条）",
        "      · 是否动了 ADR-002 的契约而没走 ADR（第 3 条）",
        "      · 若确实无文档产出，在任务卡写明「交付：无文档产出」+ 理由",
        "",
      ].join("\n"),
    );
  }
}

const merge = git(["merge", "--no-ff", "--no-commit", branch], { stdio: "inherit" });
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

const commit = git(
  ["commit", "-m", `merge: ${branch} (verified)`],
  { stdio: "inherit" },
);
if (commit.status !== 0) fail("verified merge commit failed", commit.status ?? 1);
console.log(`merged ${branch} onto main after verify`);

// Reclaim is mandatory (AGENTS.md). Never fatal — the merge already landed, and a
// locked directory must not turn a green merge into a red exit code.
const reclaimed = reclaim(branch);
for (const note of reclaimed.notes) console.log(`  ${note}`);
if (!reclaimed.ok) console.warn("  run `npm run wt:prune` once the directory is free");

console.log("next: update docs/STATUS.md (阶段 / 健康度 / 下一步), then `npm run status:board`");
