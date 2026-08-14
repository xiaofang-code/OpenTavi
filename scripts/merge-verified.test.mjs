import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const mergeVerified = path.join(here, "merge-verified.mjs");

/**
 * Give the fixture repo its own committer identity, in its own config.
 *
 * `git -c user.email=…` only covers the calls this file makes. merge-verified
 * runs as a separate process and makes its own `git merge` / `git commit`, which
 * fell through to the developer's global config. That passed on any dev machine
 * and failed on the first real CI run: GitHub runners have no git identity, so
 * both merge tests died with "Committer identity unknown" (#77). Writing it into
 * the repo config means every process working in this directory inherits it.
 */
function initRepo(dir) {
  git(dir, ["init", "-b", "main", "-q"]);
  git(dir, ["config", "user.email", "gate@test"]);
  git(dir, ["config", "user.name", "Gate"]);
}

function git(cwd, args) {
  const result = spawnSync(
    "git",
    ["-c", "user.email=gate@test", "-c", "user.name=Gate", ...args],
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
 * The fixture's `verify` fails iff the source carries the BROKEN sentinel.
 *
 * It used to shell out to the real tsc, which cost 4.6s of a 21s gate run. These
 * tests are about what merge-verified does when verify goes red — abort, leave
 * main untouched — not about TypeScript. The real verify is exercised on every
 * actual merge, so proving tsc works here was redundant, just slow.
 */
const FIXTURE_VERIFY = [
  'import { readFileSync } from "node:fs";',
  'const src = readFileSync("src/index.ts", "utf8");',
  'if (src.includes("BROKEN")) { console.error("fixture verify: BROKEN sentinel"); process.exit(1); }',
  "",
].join("\n");

function writePkg(dir, extra = {}) {
  return writeFile(
    path.join(dir, "package.json"),
    `${JSON.stringify(
      {
        name: "gate-fixture",
        private: true,
        type: "module",
        scripts: { verify: "node verify.mjs" },
        ...extra,
      },
      null,
      2,
    )}\n`,
  );
}

/**
 * Built per test with git, not copied from a template.
 *
 * A template-plus-`fs.cp` variant was measured and *lost*: 11.6s → 12.8s. A
 * `git init` repo is dozens of small files, and copying many small files on
 * Windows costs more than the ~7 git spawns it replaces. Recorded so nobody
 * "optimises" it back.
 */
async function fixture() {
  const dir = await mkdtemp(path.join(tmpdir(), "ot-gate-"));
  initRepo(dir);
  await mkdir(path.join(dir, "src"));
  await mkdir(path.join(dir, "kanban", "tasks"), { recursive: true });
  await writePkg(dir);
  await writeFile(path.join(dir, "verify.mjs"), FIXTURE_VERIFY);
  await writeFile(path.join(dir, "src/index.ts"), "export const n = 1;\n");
  await writeFile(path.join(dir, "kanban/tasks/001.md"), "id: 1\n");
  git(dir, ["add", "."]);
  git(dir, ["commit", "-q", "-m", "base"]);

  git(dir, ["checkout", "-q", "-b", "task/good"]);
  await writeFile(path.join(dir, "src/index.ts"), "export const n = 2;\n");
  git(dir, ["commit", "-q", "-am", "good change"]);

  git(dir, ["checkout", "-q", "main"]);
  git(dir, ["checkout", "-q", "-b", "task/bad"]);
  await writeFile(path.join(dir, "src/index.ts"), "export const n = BROKEN;\n");
  git(dir, ["commit", "-q", "-am", "breaks verify"]);

  git(dir, ["checkout", "-q", "main"]);
  return dir;
}

function attemptMerge(root, branch) {
  return spawnSync(process.execPath, [mergeVerified, branch], {
    cwd: root,
    encoding: "utf8",
  });
}

test("a branch whose verify fails is aborted and main is left untouched", async () => {
  const root = await fixture();
  const good = git(root, ["rev-parse", "HEAD"]);

  const attempt = attemptMerge(root, "task/bad");
  assert.notEqual(attempt.status, 0, attempt.stdout + attempt.stderr);
  assert.match(
    `${attempt.stdout}\n${attempt.stderr}`,
    /verify failed|not on main/i,
  );
  assert.equal(
    git(root, ["rev-parse", "HEAD"]),
    good,
    "the bad commit must not reach main",
  );
  assert.equal(git(root, ["branch", "--show-current"]), "main");
  assert.equal(
    git(root, ["status", "--porcelain"]),
    "",
    "the aborted merge must leave no residue",
  );
});

test("merge-verified proceeds when only kanban/ is dirty (concurrent agents' board state)", async () => {
  const root = await fixture();
  // Another agent's live board writes: one modified card, one brand-new card.
  await writeFile(
    path.join(root, "kanban/tasks/001.md"),
    "id: 1\nstatus: in-progress\n",
  );
  await writeFile(path.join(root, "kanban/tasks/002.md"), "id: 2\n");

  const attempt = attemptMerge(root, "task/good");
  const out = `${attempt.stdout}\n${attempt.stderr}`;
  assert.equal(attempt.status, 0, out);
  assert.match(out, /ignoring 2 unstaged kanban\//);
  // The merge landed, and the other agent's uncommitted board work is untouched.
  assert.match(git(root, ["log", "-1", "--pretty=%s"]), /merge: task\/good/);
  assert.match(git(root, ["status", "--porcelain"]), /kanban\/tasks\/001\.md/);
  assert.match(git(root, ["status", "--porcelain"]), /kanban\/tasks\/002\.md/);
  assert.equal(git(root, ["show", "HEAD:kanban/tasks/001.md"]), "id: 1");
});

test("merge-verified still refuses staged changes, even under kanban/", async () => {
  const root = await fixture();
  await writeFile(path.join(root, "kanban/tasks/001.md"), "id: 1\nstaged\n");
  git(root, ["add", "kanban/tasks/001.md"]);

  const attempt = attemptMerge(root, "task/good");
  assert.notEqual(attempt.status, 0);
  assert.match(
    `${attempt.stdout}\n${attempt.stderr}`,
    /staged changes would be swept/,
  );
  assert.match(git(root, ["log", "-1", "--pretty=%s"]), /base/);
});

test("merge-verified still refuses dirty code outside kanban/", async () => {
  const root = await fixture();
  await writeFile(path.join(root, "src/stray.ts"), "export const stray = 1;\n");

  const attempt = attemptMerge(root, "task/good");
  assert.notEqual(attempt.status, 0);
  assert.match(
    `${attempt.stdout}\n${attempt.stderr}`,
    /dirty outside kanban\//,
  );
});

// The docs-warning behaviour is covered by merge-gate.test.mjs against the pure
// predicate. It was originally an integration test here, but asserting on the
// stdout of a merge-verified spawned inside a merge-verified's own verify run
// proved non-reproducibly flaky (#62) — and a flaky test in the merge gate blocks
// every agent. Decision logic gets unit tests; this file asserts git outcomes only.

test("a failing commit aborts the merge instead of leaving it staged", async () => {
  const root = await fixture();
  // Strip the identity so `git commit` fails after a green verify — exactly the
  // CI condition, and the only known trigger for the #62 booby trap.
  git(root, ["config", "--unset", "user.email"]);
  git(root, ["config", "--unset", "user.name"]);
  const before = git(root, ["rev-parse", "HEAD"]);

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/good"], {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_SYSTEM: "/dev/null",
    },
  });

  assert.notEqual(attempt.status, 0);
  assert.equal(git(root, ["rev-parse", "HEAD"]), before, "main must not move");
  assert.equal(
    git(root, ["status", "--porcelain"]),
    "",
    "nothing may be left staged for another agent's commit to sweep up",
  );
  assert.equal(
    existsSync(path.join(root, ".git", "MERGE_HEAD")),
    false,
    "merge state must be gone",
  );
});

test("merge-verified refuses a branch that has not rebased onto main", async () => {
  // Needs main ahead of the branch, the opposite of what fixture() leaves behind.
  const root = await fixture();
  git(root, ["checkout", "-q", "-b", "task/old", "main"]);
  git(root, ["checkout", "-q", "main"]);
  await writeFile(path.join(root, "src/index.ts"), "export const n = 3;\n");
  git(root, ["commit", "-q", "-am", "main moved"]);

  const attempt = attemptMerge(root, "task/old");
  assert.notEqual(attempt.status, 0);
  assert.match(`${attempt.stdout}\n${attempt.stderr}`, /behind main/);
});
