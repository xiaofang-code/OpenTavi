---
id: 61
title: C8 投影其余 ACP session/update 并把工作区 MCP 交给外部 Agent
status: in-progress
priority: high
created: 2026-08-13T18:07:41.0186602+08:00
updated: 2026-08-13T18:15:35.3586555+08:00
started: 2026-08-13T18:15:35.4281402+08:00
tags:
    - acp
    - gap
claimed_by: grok-dev-3
claimed_at: 2026-08-13T18:15:35.3586555+08:00
class: standard
---

From #57 harvest. projectAcpUpdate only maps agent_message_chunk and tool_call*. plan / available_commands / current_mode are dropped. session/new should pass workspace mcp.json. Web still has no ACP entry (product, optional).
