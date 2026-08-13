---
id: 45
title: A16 把 MCP customTools 交给 createAgentSession
status: done
priority: high
created: 2026-08-13T16:34:46.876219+08:00
updated: 2026-08-13T17:07:52.0504816+08:00
started: 2026-08-13T17:02:03.2754706+08:00
completed: 2026-08-13T17:07:52.0610372+08:00
tags:
    - fix
    - mcp
    - runtime
    - gap
class: standard
---

A10: mcp-host and Pi factory are not connected. Pass workspace MCP tools as customTools. Skills additionalSkillPaths already exist but unused by Web.

[[2026-08-13]] Thu 17:07
RuntimeAdapter listTools -> createAgentSession customTools via defineTool. Names stay mcp:server/tool for the gate. Web host creates McpHost. Merged task/45-mcp-custom-tools.
