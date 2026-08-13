import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = path.dirname(fileURLToPath(import.meta.url));
const mergeVerified = path.join(here, "merge-verified.mjs");
const tsc = path.join(here, "..", "node_modules", "typescript", "bin", "tsc");

function git(cwd, args) {
  const result = spawnSync("git", ["-c", "user.email=gate@test", "-c", "user.name=Gate", ...args], {
    cwd,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")}\n${result.stderr}\n${result.stdout}`);
  }
  return result.stdout.trim();
}

function writePkg(dir, extra = {}) {
  return writeFile(
    path.join(dir, "package.json"),
    `${JSON.stringify(
      {
        name: "gate-fixture",
        private: true,
        type: "module",
        scripts: {
          verify: `node "${tsc}" --strict --noEmit --pretty false src/index.ts`,
        },
        ...extra,
      },
      null,
      2,
    )}\n`,
  );
}

test("merge-verified rejects a type error and leaves main untouched", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "ot-gate-"));
  git(root, ["init", "-b", "main"]);
  await mkdir(path.join(root, "src"));
  await writePkg(root);
  await writeFile(path.join(root, "src/index.ts"), "export const n: number = 1;\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "ok"]);
  const good = git(root, ["rev-parse", "HEAD"]);

  git(root, ["checkout", "-b", "task/bad"]);
  await writeFile(path.join(root, "src/index.ts"), 'export const n: number = "nope";\n');
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "type error"]);
  git(root, ["checkout", "main"]);

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/bad"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.notEqual(attempt.status, 0, attempt.stdout + attempt.stderr);
  assert.match(`${attempt.stdout}\n${attempt.stderr}`, /verify failed|error TS|not on main/i);
  assert.equal(git(root, ["rev-parse", "HEAD"]), good);
  assert.equal(git(root, ["branch", "--show-current"]), "main");
});

/** Repo on main with a green task branch ready to merge, plus a committed board file. */
async function mergeable() {
  const root = await mkdtemp(path.join(tmpdir(), "ot-gate-"));
  git(root, ["init", "-b", "main"]);
  await mkdir(path.join(root, "src"));
  await mkdir(path.join(root, "kanban", "tasks"), { recursive: true });
  await writePkg(root);
  await writeFile(path.join(root, "src/index.ts"), "export const n: number = 1;\n");
  await writeFile(path.join(root, "kanban/tasks/001.md"), "id: 1\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "base"]);

  git(root, ["checkout", "-b", "task/good"]);
  await writeFile(path.join(root, "src/index.ts"), "export const n: number = 2;\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "good change"]);
  git(root, ["checkout", "main"]);
  return root;
}

test("merge-verified proceeds when only kanban/ is dirty (concurrent agents' board state)", async () => {
  const root = await mergeable();
  // Another agent's live board writes: one modified card, one brand-new card.
  await writeFile(path.join(root, "kanban/tasks/001.md"), "id: 1\nstatus: in-progress\n");
  await writeFile(path.join(root, "kanban/tasks/002.md"), "id: 2\n");

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/good"], {
    cwd: root,
    encoding: "utf8",
  });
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
  const root = await mergeable();
  await writeFile(path.join(root, "kanban/tasks/001.md"), "id: 1\nstaged\n");
  git(root, ["add", "kanban/tasks/001.md"]);

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/good"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.notEqual(attempt.status, 0);
  assert.match(`${attempt.stdout}\n${attempt.stderr}`, /staged changes would be swept/);
  assert.match(git(root, ["log", "-1", "--pretty=%s"]), /base/);
});

test("merge-verified still refuses dirty code outside kanban/", async () => {
  const root = await mergeable();
  await writeFile(path.join(root, "src/stray.ts"), "export const stray = 1;\n");

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/good"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.notEqual(attempt.status, 0);
  assert.match(`${attempt.stdout}\n${attempt.stderr}`, /dirty outside kanban\//);
});

test("merge-verified warns when code changed but docs did not", async () => {
  const root = await mergeable();
  await mkdir(path.join(root, "packages", "thing"), { recursive: true });
  git(root, ["checkout", "task/good"]);
  await writeFile(path.join(root, "packages/thing/x.ts"), "export const x = 1;\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "code only"]);
  git(root, ["checkout", "main"]);

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/good"], {
    cwd: root,
    encoding: "utf8",
  });
  const out = `${attempt.stdout}\n${attempt.stderr}`;
  assert.equal(attempt.status, 0, out);
  assert.match(out, /知识沉淀检查/);
  await rm(root, { recursive: true, force: true }).catch(() => {});
});

test("merge-verified refuses a branch that has not rebased onto main", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "ot-gate-"));
  git(root, ["init", "-b", "main"]);
  await mkdir(path.join(root, "src"));
  await writePkg(root);
  await writeFile(path.join(root, "src/index.ts"), "export const n: number = 1;\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "base"]);
  git(root, ["checkout", "-b", "task/old"]);
  git(root, ["checkout", "main"]);
  await writeFile(path.join(root, "src/index.ts"), "export const n: number = 2;\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "main moved"]);

  const attempt = spawnSync(process.execPath, [mergeVerified, "task/old"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.notEqual(attempt.status, 0);
  assert.match(`${attempt.stdout}\n${attempt.stderr}`, /behind main/);
});
