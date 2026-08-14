#!/usr/bin/env node
/**
 * Clone / update reference repos next to OpenTavi (never inside this tree).
 * Usage (from repo root):
 *   node scripts/clone-refs.mjs          # P0 only
 *   node scripts/clone-refs.mjs --p1     # P0 + P1
 *   node scripts/clone-refs.mjs --all    # P0 + P1 + P2
 *   node scripts/clone-refs.mjs --dry-run
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_REFS_DIR = resolve(REPO_ROOT, "..", "opentavi-refs");
export const CLONE_DEPTH = 50;

/** FSL — do not clone. See docs/refs.md and docs/licensing.md. */
export const FORBIDDEN = ["saltbo/agent-kanban", "agent-kanban"];

export const REPOS = {
  p0: [
    {
      name: "pi",
      url: "https://github.com/earendil-works/pi.git",
      license: "MIT",
    },
    {
      name: "Proma",
      url: "https://github.com/proma-ai/Proma.git",
      license: "AGPL-3.0",
    },
    {
      name: "agent-client-protocol",
      url: "https://github.com/agentclientprotocol/agent-client-protocol.git",
      license: "Apache-2.0",
    },
    {
      name: "OpenHands",
      url: "https://github.com/OpenHands/OpenHands.git",
      license: "MIT",
    },
    {
      name: "happy",
      url: "https://github.com/slopus/happy.git",
      license: "MIT",
    },
  ],
  p1: [
    {
      name: "opencode",
      url: "https://github.com/anomalyco/opencode.git",
      license: "MIT",
    },
    {
      name: "codex",
      url: "https://github.com/openai/codex.git",
      license: "Apache-2.0",
    },
    {
      name: "modelcontextprotocol",
      url: "https://github.com/modelcontextprotocol/modelcontextprotocol.git",
      license: "Apache-2.0",
    },
  ],
  p2: [
    {
      name: "happier",
      url: "https://github.com/happier-dev/happier.git",
      license: "MIT",
    },
    {
      name: "eigent",
      url: "https://github.com/eigent-ai/eigent.git",
      license: "Apache-2.0",
    },
  ],
};

export function selectTiers(flags) {
  const all = flags.includes("--all");
  const want = new Set(["p0"]);
  if (all || flags.includes("--p1")) want.add("p1");
  if (all || flags.includes("--p2")) want.add("p2");
  return [...want];
}

export function selectedRepos(flags) {
  return selectTiers(flags).flatMap((tier) => REPOS[tier]);
}

function git(args, cwd) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function syncRepo(
  refsDir,
  repo,
  { dryRun = false, depth = CLONE_DEPTH } = {},
) {
  const dest = join(refsDir, repo.name);
  if (FORBIDDEN.some((name) => repo.url.includes(name) || repo.name === name)) {
    return { name: repo.name, action: "forbidden", ok: false };
  }
  if (existsSync(join(dest, ".git"))) {
    if (dryRun) return { name: repo.name, action: "pull", dest, ok: true };
    const pulled = git(["pull", "--ff-only"], dest);
    return {
      name: repo.name,
      action: "pull",
      dest,
      ok: pulled.status === 0,
      detail: (pulled.stderr || pulled.stdout || "").trim(),
    };
  }
  if (existsSync(dest)) {
    return {
      name: repo.name,
      action: "skip",
      dest,
      ok: false,
      detail: "exists but is not a git checkout",
    };
  }
  if (dryRun) return { name: repo.name, action: "clone", dest, ok: true };
  mkdirSync(refsDir, { recursive: true });
  const cloned = git(
    ["clone", "--depth", String(depth), repo.url, dest],
    refsDir,
  );
  return {
    name: repo.name,
    action: "clone",
    dest,
    ok: cloned.status === 0,
    detail: (cloned.stderr || cloned.stdout || "").trim(),
  };
}

export function parseArgs(argv) {
  return {
    flags: argv.filter((a) => a.startsWith("--")),
    dryRun: argv.includes("--dry-run"),
  };
}

function main(argv = process.argv.slice(2)) {
  const { flags, dryRun } = parseArgs(argv);
  const repos = selectedRepos(flags);
  const results = repos.map((repo) =>
    syncRepo(DEFAULT_REFS_DIR, repo, { dryRun }),
  );
  for (const row of results) {
    const mark = row.ok ? "ok" : "FAIL";
    console.log(
      `${mark}  ${row.action.padEnd(8)} ${row.name}  ${row.dest ?? ""}`,
    );
    if (!row.ok && row.detail) console.error(`     ${row.detail}`);
  }
  const failed = results.filter((row) => !row.ok);
  if (failed.length > 0) process.exitCode = 1;
}

const invoked = process.argv[1]
  ? resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  : false;
if (invoked) main();
