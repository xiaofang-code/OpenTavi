---
id: 43
title: A14 把 Web 接到 Workspace/Session/RuntimeAdapter/PermissionGate
status: backlog
priority: critical
created: 2026-08-13T16:34:46.5774472+08:00
updated: 2026-08-13T16:34:46.5774472+08:00
tags:
    - fix
    - workbench
    - gap
class: standard
---

A10: apps/web still uses stub workspaces and sendToPlaceholderRuntime. Wire real packages so user path can pick a workspace, persist session, run Pi adapter, and wait on PermissionGate.
