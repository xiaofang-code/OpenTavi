---
id: 43
title: A14 把 Web 接到 Workspace/Session/RuntimeAdapter/PermissionGate
status: done
priority: critical
created: 2026-08-13T16:34:46.5774472+08:00
updated: 2026-08-13T16:50:51.7494531+08:00
started: 2026-08-13T16:35:04.9351026+08:00
completed: 2026-08-13T16:50:44.7350162+08:00
tags:
    - fix
    - workbench
    - gap
class: standard
---

A10: apps/web still uses stub workspaces and sendToPlaceholderRuntime. Wire real packages so user path can pick a workspace, persist session, run Pi adapter, and wait on PermissionGate.

[[2026-08-13]] Thu 16:35
Worktree task/43-wire-web-host. Adding Node host so Web can use Workspace/Session/RuntimeAdapter/PermissionGate.

[[2026-08-13]] Thu 16:50
Host API + Vite middleware. Browser uses /api; Workspace/Session/RuntimeAdapter/PermissionGate are Node-side. Demo Pi factory hangs bash on confirm_risky. Tests pass. Merged task/43-wire-web-host.
