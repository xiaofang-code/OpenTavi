---
id: 63
title: D3 把 scripts/** 纳入 lint：biome includes 漏了整个目录
status: done
priority: medium
created: 2026-08-13T18:43:44.6433631+08:00
updated: 2026-08-14T10:36:18.106589+08:00
started: 2026-08-14T10:32:36.6128607+08:00
completed: 2026-08-14T10:36:18.1557585+08:00
tags:
    - lint
    - gap
    - workflow
class: standard
---

`biome.json` 的 `files.includes` 只有 `apps/**/*.ts` 和 `packages/**/*.ts`。**`scripts/**` 从建仓起就没被 lint 过**——merge-verified、clone-refs、install-hooks、worktree-prune、merge-gate 及各自的测试全部在 lint 之外，而合流关卡本身就跑在这些脚本上。

#62 探测（临时配置，未落盘）：9 个文件，**13 errors + 1 warning**，绝大多数是格式。

## 为什么 #62 没顺手修

要改 9 个别人的脚本文件，跟当时在飞的 #54/#60/#61 分支会撞。按 AGENTS.md「严格只完成当前认领的任务，禁止扩展范围」另开此卡。

## 交付

- `biome.json` 的 includes 加 `scripts/**/*.mjs`
- 修掉暴露出来的 13 个 error
- 顺带确认 `.githooks/`、`spikes/`、`docs/design/*.mjs` 要不要一并纳入（`docs/design/*.mjs` 按 #34 应该已经收敛，若还在就是残留）

## 验收

`npm run lint` 覆盖 scripts/ 且为绿。挑一个脚本故意写坏格式，lint 能红。

交付：无文档产出（纯工具链配置修复，无设计决策）。

[[2026-08-14]] Fri 10:32
Claimed by grok-dev-2. Worktree: ../kanban-md-task-63. Adding scripts/**/*.mjs to biome includes and fixing format errors.

[[2026-08-14]] Fri 10:36
Done by grok-dev-2. biome includes scripts/**/*.mjs. 18 files formatted. .githooks (sh) and spikes left out; docs/design mjs already gone. Probe const x=1 failed lint. Merged task/63-lint-scripts.
