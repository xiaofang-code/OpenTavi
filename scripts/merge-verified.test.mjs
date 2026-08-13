import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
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
