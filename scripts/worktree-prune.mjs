#!/usr/bin/env node
/**
 * Reclaim task worktrees. Cleanup is mandatory, not optional (AGENTS.md).
 *
 *   node scripts/worktree-prune.mjs               sweep every reclaimable worktree + stale dirs
 *   node scripts/worktree-prune.mjs task/62-foo   reclaim just that branch (used by merge-verified)
 *   node scripts/worktree-prune.mjs --dry-run     show what would go, touch nothing
 *
 * Why this exists instead of plain `git worktree remove --force`:
 * git only owns tracked files. `node_modules/` is untracked and on Windows carries
 * symlinks and open handles, so git deregisters the worktree and leaves the directory
 * on disk. That is how 27 husks accumulated by 2026-08-13, three of them 25k files each.
 * So: delete the directory ourselves (with retries), then `git worktree prune`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

const LEGACY_PREFIX = "kanban-md-task-"; // pre-2026-08-13 layout, siblings of the repo

function git(args, opts = {}) {
  return spawnSync("git", args, { encoding: "utf8", ...opts });
}

/**
 * Board home, i.e. the main worktree — NOT the cwd.
 * This script runs from inside task worktrees too, where a bare ".." points at
 * .opentavi-wt/ instead of the repo's parent. Anchor every path here instead.
 */
function boardHome() {
  const common = git([
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  ]);
  if (common.status === 0 && common.stdout.trim()) {
    return path.dirname(path.resolve(common.stdout.trim())); // <board home>/.git → <board home>
  }
  return process.cwd();
}

const HOME = boardHome();
export const WT_ROOT = path.join(HOME, "..", ".opentavi-wt");
const SIBLINGS = path.join(HOME, "..");

/** Registered worktrees, excluding board home (the first entry). */
export function listWorktrees() {
  const out = git(["worktree", "list", "--porcelain"]);
  if (out.status !== 0) return [];
  const entries = [];
  let current = null;
  for (const line of out.stdout.split("\n")) {
    if (line.startsWith("worktree ")) {
      if (current) entries.push(current);
      current = {
        dir: line.slice("worktree ".length).trim(),
        branch: null,
        bare: false,
      };
    } else if (line.startsWith("branch ") && current) {
      current.branch = line
        .slice("branch ".length)
        .trim()
        .replace(/^refs\/heads\//, "");
    } else if (line === "bare" && current) {
      current.bare = true;
    }
  }
  if (current) entries.push(current);
  return entries.slice(1); // index 0 is board home
}

function isDirty(dir) {
  const status = git(["status", "--porcelain"], { cwd: dir });
  if (status.status !== 0) return false; // unreadable → treat as gone, not as precious
  return status.stdout.trim().length > 0;
}

function removeDir(dir) {
  if (!existsSync(dir)) return true;
  try {
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 300,
    });
  } catch {
    /* fall through to the existence check */
  }
  return !existsSync(dir);
}

/**
 * Reclaim one branch's worktree and delete the branch if it is merged.
 * Safe to call when no worktree exists for the branch — that is the normal
 * case for merges done outside the worktree flow, and for the test fixtures.
 */
export function reclaim(branch, { dryRun = false, deleteBranch = true } = {}) {
  const entry = listWorktrees().find((w) => w.branch === branch);
  const notes = [];

  if (entry) {
    if (isDirty(entry.dir)) {
      return {
        ok: false,
        notes: [`worktree ${entry.dir} has uncommitted changes; left alone`],
      };
    }
    if (dryRun) {
      notes.push(`would remove worktree ${entry.dir}`);
    } else if (removeDir(entry.dir)) {
      notes.push(`removed worktree ${path.basename(entry.dir)}`);
    } else {
      return {
        ok: false,
        notes: [
          `could not delete ${entry.dir} (locked?); run npm run wt:prune later`,
        ],
      };
    }
  }

  if (!dryRun) git(["worktree", "prune"]);

  if (deleteBranch) {
    // -d, never -D: refuses if the branch is not merged, which is the guard we want.
    const del = dryRun ? { status: 0 } : git(["branch", "-d", branch]);
    if (del.status === 0)
      notes.push(
        dryRun ? `would delete branch ${branch}` : `deleted branch ${branch}`,
      );
  }

  return { ok: true, notes };
}

/** Directories under the worktree root / legacy locations that git no longer knows about. */
function staleDirs() {
  const registered = new Set(listWorktrees().map((w) => path.resolve(w.dir)));
  const found = [];
  const scan = (parent, filter) => {
    if (!existsSync(parent)) return;
    for (const name of readdirSync(parent)) {
      if (!filter(name)) continue;
      const full = path.resolve(parent, name);
      if (!registered.has(full)) found.push(full);
    }
  };
  scan(WT_ROOT, () => true);
  scan(SIBLINGS, (n) => n.startsWith(LEGACY_PREFIX));
  return found;
}

function sweep({ dryRun }) {
  let removed = 0;
  let kept = 0;

  for (const w of listWorktrees()) {
    if (!w.branch) continue;
    const merged = git(["rev-list", "--count", `${w.branch}..main`]);
    const ahead = git(["rev-list", "--count", `main..${w.branch}`]);
    if (merged.status !== 0 || ahead.status !== 0) continue;
    if (Number(ahead.stdout.trim()) > 0) {
      kept++;
      console.log(
        `  keep   ${path.basename(w.dir)} (${w.branch} has unmerged commits)`,
      );
      continue;
    }
    const r = reclaim(w.branch, { dryRun });
    for (const n of r.notes)
      console.log(`  ${r.ok ? "sweep " : "skip  "} ${n}`);
    if (r.ok) removed++;
    else kept++;
  }

  for (const dir of staleDirs()) {
    if (dryRun) {
      console.log(`  sweep  would remove stale dir ${path.basename(dir)}`);
      removed++;
    } else if (removeDir(dir)) {
      console.log(`  sweep  removed stale dir ${path.basename(dir)}`);
      removed++;
    } else {
      console.log(
        `  skip   ${dir} is locked; close any shell or editor inside it`,
      );
      kept++;
    }
  }

  if (!dryRun) git(["worktree", "prune"]);
  console.log(`worktree prune: ${removed} reclaimed, ${kept} left alone`);
}

const invokedDirectly =
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith("worktree-prune.mjs");
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const branch = args.find((a) => !a.startsWith("--"));
  if (branch) {
    const r = reclaim(branch, { dryRun });
    for (const n of r.notes) console.log(`  ${n}`);
    process.exit(r.ok ? 0 : 1);
  } else {
    sweep({ dryRun });
  }
}
