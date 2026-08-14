#!/usr/bin/env node
/**
 * Lint the knowledge base the way we lint code.
 *
 *   npm run docs:check            problems fail, staleness warns
 *   npm run docs:check -- --strict  staleness fails too
 *
 * Why this exists: #62 built the docs structure and wrote the rules into
 * AGENTS.md, but every rule was an "ought". Within hours the index had lost a
 * whole new ADR, ADR-002 (the declared single source of truth for module
 * contracts) had no pointer to the ADR amending it, and the README package
 * table was four packages behind. Rules nobody can check are wishes.
 *
 * Every check below is decidable from the files alone. The decision logic is
 * pure and unit-tested; only the CLI at the bottom touches disk or git.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/** Files that are the index/status themselves and so cannot list themselves. */
const INDEX_EXEMPT = new Set(["README.md", "STATUS.md"]);

// ---------------------------------------------------------------- pure checks

/**
 * Every doc under docs/ must appear in the knowledge-base index.
 * @param docPaths paths relative to docs/, e.g. "adr/004-memory.md"
 */
export function checkIndex(docPaths, indexText) {
  return docPaths
    .filter((p) => !INDEX_EXEMPT.has(p))
    .filter((p) => !indexText.includes(p))
    .map(
      (p) =>
        `docs/README.md 没有登记 docs/${p}（知识库入口漏了一份文档，新窗口找不到它）`,
    );
}

/**
 * The root README table must match the workspaces on disk, both directions.
 * @param dirs workspace paths, e.g. ["packages/memory", "apps/web"]
 */
export function checkPackageTable(dirs, readmeText) {
  const problems = [];
  for (const d of dirs) {
    if (!readmeText.includes(d)) {
      problems.push(`README.md 的路径表里没有 ${d}（包建了但表没跟上）`);
    }
  }
  const listed = [
    ...readmeText.matchAll(/`((?:packages|apps)\/[a-z0-9-]+)`/g),
  ].map((m) => m[1]);
  for (const l of new Set(listed)) {
    if (!dirs.includes(l)) {
      problems.push(`README.md 的路径表列了 ${l}，但它不存在（表比现实旧）`);
    }
  }
  return problems;
}

/**
 * An ADR that declares it amends or supersedes another must be reachable from
 * that other one. Otherwise the superseded ADR keeps reading as current — which
 * is exactly how ADR-002 ended up claiming Memory does not exist.
 * @param adrs [{ file, id, text }] where id is like "004"
 */
export function checkAdrBacklinks(adrs) {
  const problems = [];
  const byId = new Map(adrs.map((a) => [a.id, a]));
  for (const adr of adrs) {
    for (const targetId of declaredAmendments(adr.text)) {
      const target = byId.get(targetId);
      if (!target) {
        problems.push(`${adr.file} 声明修订 ADR-${targetId}，但找不到那份 ADR`);
        continue;
      }
      if (!target.text.includes(`ADR-${adr.id}`)) {
        problems.push(
          `${target.file} 没有回指 ADR-${adr.id}，而后者声明修订了它` +
            `（只读 ${path.basename(target.file)} 会得到过时的契约）`,
        );
      }
    }
  }
  return problems;
}

/** ADR ids named on a `- 修订：…` / `- 取代：…` header line. */
export function declaredAmendments(text) {
  const ids = new Set();
  for (const line of text.split("\n")) {
    if (!/^-\s*(修订|取代|Supersedes|Amends)\s*[：:]/.test(line)) continue;
    for (const m of line.matchAll(/ADR-(\d+)/g)) ids.add(m[1]);
  }
  return [...ids];
}

/**
 * Relative markdown links must resolve.
 * @param files [{ file, text }] with file relative to the repo root
 * @param exists (repoRelativePath) => boolean
 */
export function checkLinks(files, exists) {
  const problems = [];
  for (const { file, text } of files) {
    for (const target of relativeLinks(text)) {
      const resolved = path.posix.normalize(
        path.posix.join(path.posix.dirname(file), target),
      );
      if (!exists(resolved)) {
        problems.push(`${file} 链接断了：${target} → ${resolved} 不存在`);
      }
    }
  }
  return problems;
}

/** Link targets that point at repo files (not http/anchor/mail). */
export function relativeLinks(text) {
  const targets = [];
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const raw = m[1];
    if (/^(https?:|mailto:|#)/.test(raw)) continue;
    const withoutAnchor = raw.split("#")[0];
    if (!withoutAnchor) continue;
    targets.push(withoutAnchor);
  }
  return targets;
}

/**
 * STATUS.md must stay a real handoff artifact: dated, carrying its auto-written
 * board block, and citing commits that actually exist.
 *
 * Staleness is a WARNING, not a problem. A date-triggered failure would turn the
 * repo red one morning with nobody having changed anything — the same class of
 * landmine as a flaky test inside the merge gate (#62).
 *
 * @param asOf "YYYY-MM-DD" to measure staleness against — the repo's last commit
 *   date, not wall-clock, and passed in so this stays pure and testable
 * @param shaExists (sha) => boolean
 */
export function checkStatus(text, { asOf, shaExists, maxAgeDays = 3 }) {
  const problems = [];
  const warnings = [];

  const dateMatch = text.match(/最后更新[：:]\s*(\d{4}-\d{2}-\d{2})/);
  if (!dateMatch) {
    problems.push("docs/STATUS.md 缺「最后更新：YYYY-MM-DD」行");
  }
  if (!text.includes("<!-- BEGIN kanban-md context -->")) {
    problems.push(
      "docs/STATUS.md 缺 kanban-md context 标记块（`npm run status:board` 无处可写）",
    );
  }

  for (const m of text.matchAll(/实测于\s*`([0-9a-f]{7,40})`/g)) {
    if (!shaExists(m[1])) {
      problems.push(
        `docs/STATUS.md 引用的 commit ${m[1]} 不在历史里（记录的是另一个世界的状态）`,
      );
    }
  }

  if (dateMatch) {
    const age = daysBetween(dateMatch[1], asOf);
    if (age > maxAgeDays) {
      warnings.push(
        `docs/STATUS.md 已 ${age} 天没更新（上次 ${dateMatch[1]}），新窗口读到的可能是旧世界`,
      );
    }
  }

  return { problems, warnings };
}

/**
 * If STATUS cites commit shas, CI must check out full history or every one of
 * those shas fails to resolve and the build goes red for a reason unrelated to
 * the code. `actions/checkout` defaults to a shallow clone, so this must be
 * asked for explicitly. Verified by cloning with --depth 1 and watching
 * docs:check fail (#67); a comment in the yaml is not enough to keep it.
 */
export function checkCiFetchDepth(ciYaml, statusCitesShas) {
  if (!statusCitesShas || ciYaml === null) return [];
  if (/fetch-depth:\s*0/.test(ciYaml)) return [];
  return [
    "docs/STATUS.md 引用了 commit sha，但 .github/workflows/ci.yml 没有 `fetch-depth: 0`" +
      " —— actions/checkout 默认浅克隆，届时这些 sha 一个都查不到，CI 必红",
  ];
}

/**
 * CI runs verify's stages as separate steps so a failure names itself in the
 * publicly readable jobs API. That buys diagnosability at the cost of a second
 * copy of "what verify consists of", which will drift. This is the guard.
 *
 * @param verifyScript the `verify` entry from package.json
 * @param ciYaml the workflow, or null when there is none
 */
export function checkCiStagesMatchVerify(verifyScript, ciYaml) {
  if (ciYaml === null) return [];
  const wanted = [...verifyScript.matchAll(/npm run ([a-z:]+)/g)].map(
    (m) => m[1],
  );
  // Either spelling counts: the bare stage, or the ci-run.mjs wrapper that
  // republishes failures as annotations (#79).
  const got = [
    ...ciYaml.matchAll(
      /^\s*-\s*run:\s*(?:npm run|node scripts\/ci-run\.mjs) ([a-z:]+)\s*$/gm,
    ),
  ].map((m) => m[1]);
  if (wanted.join(" ") === got.join(" ")) return [];
  return [
    "`.github/workflows/ci.yml` 的阶段与 package.json 的 `verify` 不一致 ——" +
      ` verify=[${wanted.join(", ")}]，ci=[${got.join(", ") || "空"}]。` +
      "CI 少跑一段就等于那段没有关卡",
  ];
}

/** Whole days from `from` to `to`, both "YYYY-MM-DD". Negative clamps to 0. */
export function daysBetween(from, to) {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 86400000));
}

// ------------------------------------------------------------------------ CLI

function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full, base));
    else if (name.endsWith(".md"))
      out.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return out;
}

function workspaceDirs(root) {
  const out = [];
  for (const group of ["packages", "apps"]) {
    const dir = path.join(root, group);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (statSync(path.join(dir, name)).isDirectory())
        out.push(`${group}/${name}`);
    }
  }
  return out;
}

function run(root, { strict }) {
  const read = (rel) => readFileSync(path.join(root, rel), "utf8");
  const docPaths = walk(path.join(root, "docs"));

  const adrs = docPaths
    .filter((p) => p.startsWith("adr/"))
    .map((p) => {
      const text = read(`docs/${p}`);
      const id = text.match(/^#\s*ADR-(\d+)/m)?.[1];
      return id ? { file: `docs/${p}`, id, text } : null;
    })
    .filter(Boolean);

  // Entry points are linted too — a broken link in README/AGENTS.md is where a
  // new window actually lands.
  const linkFiles = [
    ...docPaths.map((p) => ({ file: `docs/${p}`, text: read(`docs/${p}`) })),
    ...["README.md", "AGENTS.md"].map((f) => ({ file: f, text: read(f) })),
  ];

  // Measured against the last commit date, not wall-clock: a repo nobody is
  // touching should not drift into a warning on its own.
  const status = checkStatus(read("docs/STATUS.md"), {
    asOf: gitOutput(root, ["log", "-1", "--format=%cs"]) || "1970-01-01",
    shaExists: (sha) => gitOk(root, ["cat-file", "-e", `${sha}^{commit}`]),
  });

  const ciPath = path.join(root, ".github", "workflows", "ci.yml");
  const problems = [
    ...checkIndex(docPaths, read("docs/README.md")),
    ...checkPackageTable(workspaceDirs(root), read("README.md")),
    ...checkAdrBacklinks(adrs),
    ...checkLinks(linkFiles, (p) => existsSync(path.join(root, p))),
    ...checkCiFetchDepth(
      existsSync(ciPath) ? readFileSync(ciPath, "utf8") : null,
      /实测于\s*`[0-9a-f]{7,40}`/.test(read("docs/STATUS.md")),
    ),
    ...checkCiStagesMatchVerify(
      JSON.parse(read("package.json")).scripts.verify,
      existsSync(ciPath) ? readFileSync(ciPath, "utf8") : null,
    ),
    ...status.problems,
  ];
  const warnings = status.warnings;

  for (const w of warnings) console.warn(`  ⚠ ${w}`);
  if (problems.length) {
    console.error(`\ndocs:check 发现 ${problems.length} 处不一致：\n`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    console.error(
      "\n知识库失真会让新窗口读到假的世界。修好，或按 AGENTS.md 走 ADR。\n",
    );
    return 1;
  }
  if (strict && warnings.length) {
    console.error("\n--strict：上面的警告按错误处理\n");
    return 1;
  }
  console.log(
    `docs:check ok — ${docPaths.length} 份文档、${adrs.length} 份 ADR、${linkFiles.length} 个文件的链接`,
  );
  return 0;
}

function gitOutput(cwd, args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "";
}

function gitOk(cwd, args) {
  return spawnSync("git", args, { cwd, encoding: "utf8" }).status === 0;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]).endsWith("docs-check.mjs");
if (invokedDirectly) {
  const root = path.resolve(path.dirname(process.argv[1]), "..");
  process.exit(run(root, { strict: process.argv.includes("--strict") }));
}
