import assert from "node:assert/strict";
import test from "node:test";
import {
  checkAdrBacklinks,
  checkCiFetchDepth,
  checkCiStagesMatchVerify,
  checkIndex,
  checkLinks,
  checkPackageTable,
  checkStatus,
  daysBetween,
  declaredAmendments,
  relativeLinks,
} from "./docs-check.mjs";

// ---------------------------------------------------------------------- index

test("an unindexed doc is reported", () => {
  const problems = checkIndex(["adr/004-memory.md"], "# 知识库\n");
  assert.equal(problems.length, 1);
  assert.match(problems[0], /adr\/004-memory\.md/);
});

test("a doc linked from the index passes", () => {
  assert.deepEqual(
    checkIndex(["adr/004-memory.md"], "[004](./adr/004-memory.md)"),
    [],
  );
});

test("README.md and STATUS.md are exempt — they are the index and the status", () => {
  assert.deepEqual(checkIndex(["README.md", "STATUS.md"], ""), []);
});

// -------------------------------------------------------------- package table

test("a package missing from the README table is reported", () => {
  const problems = checkPackageTable(
    ["packages/chat", "packages/memory"],
    "| `packages/chat` | … |",
  );
  assert.equal(
    problems.length,
    1,
    "only the unlisted package, not the correctly listed one",
  );
  assert.match(problems[0], /没有 packages\/memory/);
});

test("both directions are reported at once when both are wrong", () => {
  // packages/memory exists but is unlisted; packages/chat is listed but gone.
  const problems = checkPackageTable(
    ["packages/memory"],
    "| `packages/chat` | … |",
  );
  assert.equal(problems.length, 2);
  assert.ok(problems.some((p) => /没有 packages\/memory/.test(p)));
  assert.ok(problems.some((p) => /packages\/chat.*不存在/.test(p)));
});

test("a README table entry with no package behind it is reported", () => {
  const problems = checkPackageTable([], "| `packages/ghost` | … |");
  assert.equal(problems.length, 1);
  assert.match(problems[0], /packages\/ghost.*不存在/);
});

test("apps are covered too, not just packages", () => {
  assert.deepEqual(checkPackageTable(["apps/pwa"], "| `apps/pwa` | … |"), []);
  assert.equal(checkPackageTable(["apps/pwa"], "").length, 1);
});

// ------------------------------------------------------------- ADR back-links

const ADR_004 = "# ADR-004 Memory\n- 修订：ADR-002 未列 Memory。\n";

test("an amended ADR that never points back is reported", () => {
  const problems = checkAdrBacklinks([
    {
      file: "docs/adr/002-modules.md",
      id: "002",
      text: "# ADR-002 模块清单\n十个模块。\n",
    },
    { file: "docs/adr/004-memory.md", id: "004", text: ADR_004 },
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /002-modules\.md 没有回指 ADR-004/);
});

test("a back-pointer clears it", () => {
  const problems = checkAdrBacklinks([
    {
      file: "docs/adr/002-modules.md",
      id: "002",
      text: "# ADR-002\n第 12 个模块见 ADR-004。\n",
    },
    { file: "docs/adr/004-memory.md", id: "004", text: ADR_004 },
  ]);
  assert.deepEqual(problems, []);
});

test("amending an ADR that does not exist is reported", () => {
  const problems = checkAdrBacklinks([
    {
      file: "docs/adr/009-x.md",
      id: "009",
      text: "# ADR-009\n- 修订：ADR-777\n",
    },
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /找不到那份 ADR/);
});

test("only header declaration lines count, not passing prose mentions", () => {
  // ADR-001 says it supersedes the handbook, not an ADR — must not be parsed as one.
  assert.deepEqual(
    declaredAmendments("- 取代：建设手册「三层全自研」的默认读法"),
    [],
  );
  // A body sentence naming an ADR is a reference, not a declaration.
  assert.deepEqual(
    declaredAmendments("我们在正文里讨论了 ADR-002 的边界。"),
    [],
  );
  assert.deepEqual(declaredAmendments("- 前置：ADR-001（C）、ADR-002"), []);
  assert.deepEqual(declaredAmendments("- 修订：ADR-002 未列 Memory"), ["002"]);
  assert.deepEqual(declaredAmendments("- Supersedes: ADR-001 and ADR-003"), [
    "001",
    "003",
  ]);
});

// ---------------------------------------------------------------------- links

test("a broken relative link is reported with both the raw and resolved path", () => {
  const problems = checkLinks(
    [{ file: "docs/README.md", text: "[x](./adr/999.md)" }],
    () => false,
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /\.\/adr\/999\.md/);
  assert.match(problems[0], /docs\/adr\/999\.md/);
});

test("links are resolved relative to the file that contains them", () => {
  const seen = [];
  checkLinks(
    [{ file: "docs/adr/004-memory.md", text: "[up](../README.md)" }],
    (p) => {
      seen.push(p);
      return true;
    },
  );
  assert.deepEqual(seen, ["docs/README.md"]);
});

test("external, anchor and mail links are not filesystem targets", () => {
  assert.deepEqual(
    relativeLinks("[a](https://x.dev) [b](#part) [c](mailto:x@y.z)"),
    [],
  );
});

test("an anchor on a real file still checks the file", () => {
  assert.deepEqual(relativeLinks("[a](./architecture.md#section-4)"), [
    "./architecture.md",
  ]);
});

// --------------------------------------------------------------------- status

const OK_STATUS =
  "- 最后更新：2026-08-14\n实测于 `fc26c7e`\n<!-- BEGIN kanban-md context -->\n";
const always = () => true;

test("a well-formed STATUS passes clean", () => {
  const r = checkStatus(OK_STATUS, { asOf: "2026-08-14", shaExists: always });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.warnings, []);
});

test("a missing date line and missing board block are both problems", () => {
  const r = checkStatus("# 当前状态\n", {
    asOf: "2026-08-14",
    shaExists: always,
  });
  assert.equal(r.problems.length, 2);
});

test("a cited commit that is not in history is a problem, not a warning", () => {
  const r = checkStatus(OK_STATUS, {
    asOf: "2026-08-14",
    shaExists: () => false,
  });
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0], /fc26c7e/);
});

test("staleness warns but never fails — a date must not redden the repo on its own", () => {
  const r = checkStatus(OK_STATUS, { asOf: "2026-09-01", shaExists: always });
  assert.deepEqual(
    r.problems,
    [],
    "staleness must stay out of the failure path",
  );
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /18 天/);
});

test("staleness is measured against repo activity, so a quiet repo stays quiet", () => {
  const r = checkStatus(OK_STATUS, { asOf: "2026-08-14", shaExists: always });
  assert.deepEqual(r.warnings, []);
});

test("daysBetween counts whole days and never goes negative", () => {
  assert.equal(daysBetween("2026-08-14", "2026-08-14"), 0);
  assert.equal(daysBetween("2026-08-11", "2026-08-14"), 3);
  assert.equal(
    daysBetween("2026-08-20", "2026-08-14"),
    0,
    "STATUS dated ahead is not negative staleness",
  );
});

// ------------------------------------------------------------------------- CI

const SHALLOW = "      - uses: actions/checkout@v4\n";
const FULL =
  "      - uses: actions/checkout@v4\n        with:\n          fetch-depth: 0\n";

test("citing shas while CI clones shallow is reported", () => {
  // Reproduced for real in #67: `git clone --depth 1` then docs:check →
  // "引用的 commit d1248c1 不在历史里".
  const problems = checkCiFetchDepth(SHALLOW, true);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /fetch-depth: 0/);
});

test("asking for full history clears it", () => {
  assert.deepEqual(checkCiFetchDepth(FULL, true), []);
});

test("a STATUS citing no sha does not need full history", () => {
  assert.deepEqual(checkCiFetchDepth(SHALLOW, false), []);
});

test("no CI file at all is not this check's problem", () => {
  assert.deepEqual(checkCiFetchDepth(null, true), []);
});

// CI runs verify's stages as separate steps so the publicly readable jobs API
// names the failing one. That second copy of "what verify is" must not drift.

const ciWith = (...stages) =>
  [
    "      - run: npm ci",
    ...stages.map((s) => `      - run: npm run ${s}`),
  ].join("\n");

test("a stage present in verify but missing from CI is reported", () => {
  const problems = checkCiStagesMatchVerify(
    "npm run typecheck && npm run test && npm run lint",
    ciWith("typecheck", "test"),
  );
  assert.equal(problems.length, 1);
  assert.match(problems[0], /lint/);
});

test("an identical stage list passes", () => {
  assert.deepEqual(
    checkCiStagesMatchVerify(
      "npm run typecheck && npm run test",
      ciWith("typecheck", "test"),
    ),
    [],
  );
});

test("order matters — a different order is a different gate", () => {
  assert.equal(
    checkCiStagesMatchVerify(
      "npm run typecheck && npm run test",
      ciWith("test", "typecheck"),
    ).length,
    1,
  );
});

test("an extra CI stage verify does not have is also drift", () => {
  assert.equal(
    checkCiStagesMatchVerify(
      "npm run typecheck",
      ciWith("typecheck", "smoke:web"),
    ).length,
    1,
  );
});

test("`npm ci` and other run steps are not mistaken for stages", () => {
  assert.deepEqual(
    checkCiStagesMatchVerify("npm run typecheck", ciWith("typecheck")),
    [],
  );
});

test("colons in stage names survive the comparison", () => {
  assert.deepEqual(
    checkCiStagesMatchVerify(
      "npm run arch:check && npm run docs:check",
      ciWith("arch:check", "docs:check"),
    ),
    [],
  );
});

test("no CI file means nothing to compare", () => {
  assert.deepEqual(checkCiStagesMatchVerify("npm run typecheck", null), []);
});
