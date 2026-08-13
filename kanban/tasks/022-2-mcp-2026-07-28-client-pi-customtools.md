---
id: 22
title: 阶段2：MCP 2026-07-28 client 映射 Pi customTools
status: done
priority: high
created: 2026-08-13T15:34:57.9626938+08:00
updated: 2026-08-13T15:53:29.9091125+08:00
started: 2026-08-13T15:50:04.5006091+08:00
completed: 2026-08-13T15:53:29.9152116+08:00
tags:
    - phase-2
    - mcp
depends_on:
    - 13
    - 9
    - 11
    - 14
class: standard
---

按 docs/adr/mcp-version.md。stdio + Streamable HTTP。无 session id。接到 Pi customTools。

[[2026-08-13]] Thu 15:51
Claimed by grok-dev-2. Worktree: ../kanban-md-task-22. Implementing @opentavi/mcp-host: pin 2026-07-28, stdio+HTTP, map to Pi customTools.

[[2026-08-13]] Thu 15:53
Done by grok-dev-2. @opentavi/mcp-host pins 2026-07-28, stdio+HTTP, names mcp:server/tool, execute+MRTR. Live stdio vs spike echo/confirm-echo. Merged task/22-mcp-host.
