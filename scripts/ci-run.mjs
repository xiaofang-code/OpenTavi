#!/usr/bin/env node
/**
 * Run one verify stage and, if it fails, republish the interesting lines as
 * GitHub `::error::` workflow commands.
 *
 *   node scripts/ci-run.mjs test
 *
 * Why: Actions logs need a token to read. The annotations API does not, and
 * GitHub turns every `::error::` line into an annotation. Without this, a red
 * build reports only "Process completed with exit code 1" to anyone without
 * repo-scoped credentials — which is how #77/#78 turned into a guessing game.
 *
 * Outside Actions it is a transparent passthrough, so `node scripts/ci-run.mjs
 * test` locally behaves exactly like `npm run test`.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

/** Lines worth turning into annotations, newest failure context first. */
export function interestingLines(output, limit = 30) {
  const lines = output.split(/\r?\n/);
  const patterns = [
    /^not ok \d+/, // node:test TAP failure
    /^\s*✖/, // node:test spec reporter failure
    /^#\s*fail \d+/,
    /AssertionError/,
    /^\s*(?:Error|TypeError|ReferenceError|SyntaxError):/,
    /error TS\d+/, // tsc
    /^\s*✗/, // our own checks (arch:check / docs:check)
    /Cannot find (?:module|package)/,
    /ENOENT|EACCES|EADDRINUSE/,
  ];
  const hits = lines.filter((l) => l.trim() && patterns.some((p) => p.test(l)));
  // Nothing matched: the stage failed in a shape we do not recognise, so fall
  // back to the tail rather than reporting nothing at all.
  const chosen = hits.length
    ? hits
    : lines.filter((l) => l.trim()).slice(-limit);
  return chosen.slice(0, limit);
}

/** `::error::` needs its payload on one line; %0A is the escape for a newline. */
export function toAnnotations(lines, stage) {
  return lines.map(
    (l) => `::error title=${stage}::${l.replace(/\r?\n/g, "%0A").trim()}`,
  );
}

// ------------------------------------------------------------------------ CLI

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]).endsWith("ci-run.mjs");

if (invokedDirectly) {
  const stage = process.argv[2];
  if (!stage) {
    console.error("usage: node scripts/ci-run.mjs <verify stage>");
    process.exit(2);
  }

  // Captured, not inherited, because the output has to be re-read on failure.
  const r = spawnSync("npm", ["run", stage], {
    encoding: "utf8",
    shell: process.platform === "win32",
    env: { ...process.env, FORCE_COLOR: "0" },
  });

  process.stdout.write(r.stdout ?? "");
  process.stderr.write(r.stderr ?? "");

  if (r.status !== 0 && process.env.GITHUB_ACTIONS === "true") {
    const lines = interestingLines(`${r.stdout ?? ""}\n${r.stderr ?? ""}`);
    for (const a of toAnnotations(lines, stage)) console.log(a);
  }
  process.exit(r.status ?? 1);
}
