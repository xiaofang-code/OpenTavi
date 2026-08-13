---
id: 21
title: 阶段2：嵌入 Pi createAgentSession
status: done
priority: high
created: 2026-08-13T15:34:57.7974457+08:00
updated: 2026-08-13T15:52:46.3703786+08:00
started: 2026-08-13T15:49:09.324809+08:00
completed: 2026-08-13T15:52:46.3845039+08:00
tags:
    - phase-2
    - runtime
    - pi
depends_on:
    - 13
    - 14
    - 15
    - 16
    - 17
class: standard
---

进程内 SDK，不用 CLI。四工具 + beforeToolCall 接权限门。事件投影到 #16 总线。禁止自研循环。

[[2026-08-13]] Thu 15:49
Worktree task/21-embed-pi-runtime. Porting PermissionGate into packages/permission; RuntimeAdapter wraps createAgentSession + beforeToolCall + EventBus.

[[2026-08-13]] Thu 15:52
Done by grok-dev-3. packages/runtime createRuntimeAdapter wraps Pi session: beforeToolCall→PermissionGate, Pi events→EventBus. createPermissionGate ported into packages/permission. No CLI. loadCreateAgentSession() optional-imports @earendil-works/pi-coding-agent.
