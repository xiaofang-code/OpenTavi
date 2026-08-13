---
id: 15
title: 搭建仓库骨架（monorepo / packages 划分）
status: done
priority: high
created: 2026-08-13T15:13:23.2733623+08:00
updated: 2026-08-13T15:44:54.7053112+08:00
started: 2026-08-13T15:38:06.1147892+08:00
completed: 2026-08-13T15:44:54.7120122+08:00
tags:
    - infra
depends_on:
    - 14
class: standard
---

按 #14 定下的模块清单落目录，不要照抄建设手册第5节的骨架——那是范围决策前的草案。

验收：
- monorepo 工具链选定并可跑（build / typecheck / test / lint 四条命令）
- 每个 package 有 README 说明职责与依赖方向
- CI 最小配置（至少 typecheck + test）
- 与 #2 的 worktree 认领工作流不冲突

注意：docs/ 下预留 architecture.md / extension-guide.md / remote-control.md / roadmap.md 位置，但不要写空壳文件。

[[2026-08-13]] Thu 15:38
Worktree task/15-monorepo-skeleton. Scaffolding npm workspaces from ADR-002 (not handbook §5).

[[2026-08-13]] Thu 15:44
Done by grok-dev-3. npm workspaces + tsc project refs + biome + GitHub Actions. Commands: build/typecheck/test/lint. Packages follow ADR-002, not handbook §5. No empty docs/*.md shells.
