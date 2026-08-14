/**
 * Pure decision logic for the merge gate. Kept separate from merge-verified.mjs
 * so tests can exercise it without spawning a merge-verified inside a
 * merge-verified — that nesting proved flaky and a flaky gate blocks everyone.
 */

/** Path portion of a `git status --porcelain` line (`XY<space>path`). */
export function statusPath(line) {
  return line.slice(3);
}

/**
 * Split porcelain status lines into what may pass the gate and what may not.
 *
 *  - staged: fatal. `merge --no-commit` stages its result and the follow-up
 *    `git commit` commits the whole index, so staged work rides along.
 *  - codeDirty: fatal. Dirty code is dirty code.
 *  - boardDirty: allowed. kanban-md writes board state into board home
 *    continuously without committing it, so with several agents running the
 *    tree is never clean — and a gate that can never pass gets bypassed.
 *    Unstaged files are not in the index, so they cannot enter the merge
 *    commit; if the merge itself would clobber one, git refuses on its own.
 */
export function classifyDirty(porcelain) {
  const entries = porcelain.split("\n").filter(Boolean);
  const staged = entries.filter((l) => l[0] !== " " && l[0] !== "?");
  const unstaged = entries.filter((l) => !staged.includes(l));
  const codeDirty = unstaged.filter(
    (l) => !statusPath(l).startsWith("kanban/"),
  );
  const boardDirty = unstaged.filter((l) =>
    statusPath(l).startsWith("kanban/"),
  );
  return { staged, codeDirty, boardDirty };
}

/**
 * Knowledge-sedimentation check (AGENTS.md): code moved but docs did not.
 * Returns true when the branch deserves a warning.
 */
export function needsDocsWarning(changedFiles) {
  const touchedCode = changedFiles.some(
    (f) => f.startsWith("packages/") || f.startsWith("apps/"),
  );
  const touchedDocs = changedFiles.some((f) => f.startsWith("docs/"));
  return touchedCode && !touchedDocs;
}

export const DOCS_WARNING = [
  "",
  "  ⚠ 知识沉淀检查：本分支改了 packages/ 或 apps/，但没有动 docs/。",
  "    合流不受阻，但请确认：",
  "      · 卡里的设计推理是否已搬进 docs/（AGENTS.md「知识沉淀」第 2 条）",
  "      · 是否动了 ADR-002 的契约而没走 ADR（第 3 条）",
  "      · 若确实无文档产出，在任务卡写明「交付：无文档产出」+ 理由",
  "",
].join("\n");
