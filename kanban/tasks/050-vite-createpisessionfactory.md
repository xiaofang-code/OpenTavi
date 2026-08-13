---
id: 50
title: Vite 默认用 createPiSessionFactory 跑真四工具
status: done
priority: critical
created: 2026-08-13T17:33:45.8914282+08:00
updated: 2026-08-13T17:38:13.6990839+08:00
started: 2026-08-13T17:34:07.5154317+08:00
completed: 2026-08-13T17:38:13.7138967+08:00
tags:
    - phase-2
    - gap
    - runtime
depends_on:
    - 48
class: standard
---

From #48: createWebApp still defaults to createDemoPiFactory. Agent user path cannot read/write files or run real bash. Wire createPiSessionFactory as the Vite default; keep demo factory for tests.

[[2026-08-13]] Thu 17:34
Claimed by grok-dev-2. Worktree: ../kanban-md-task-50. Vite/createWebApp default createPiSessionFactory; host tests keep demo factory.

[[2026-08-13]] Thu 17:38
Done by grok-dev-2. createWebApp default is createPiSessionFactory. host.test.ts still injects createDemoPiFactory. Merged task/50-real-pi-default.
