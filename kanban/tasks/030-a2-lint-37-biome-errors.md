---
id: 30
title: A2 修复 lint：37 个 biome errors 与行尾统一
status: done
priority: high
created: 2026-08-13T16:06:49.731243+08:00
updated: 2026-08-13T16:17:40.7159688+08:00
started: 2026-08-13T16:14:46.9771618+08:00
completed: 2026-08-13T16:17:40.7271452+08:00
tags:
    - fix
    - ci
class: standard
---

npm run lint 退出码 1：Found 37 errors, 1 warning, 1 info（checked 38 files）。

绝大多数是 CRLF 行尾（诊断里满屏 ␍）。仓库有 .gitattributes（0.1KB）但显然没管住实际文件。

要做的：
- 确定行尾策略并写死：.gitattributes 的 text=auto eol=lf 与 biome 的 formatter.lineEnding 必须一致，不能互相打架
- 一次性规范化已有文件（git add --renormalize .）
- 逐条处理剩余的非行尾错误（用 --max-diagnostics 调大限制看全）
- Windows 开发机上确认 git config core.autocrlf 不会把修好的又改回去

验收：npm run lint 退出码 0；在 Windows 与 Linux 两种 checkout 下结果一致

[[2026-08-13]] Thu 16:14
Worktree task/30-fix-lint-line-endings. Aligning .gitattributes + biome lineEnding, then renormalize and fix remaining lint.

[[2026-08-13]] Thu 16:17
Done by grok-dev-3. * text=auto eol=lf + biome formatter.lineEnding=lf + .editorconfig. Local core.autocrlf=false. npm run lint exits 0. Unused sessionId renamed. Branch task/30-fix-lint-line-endings merged.
