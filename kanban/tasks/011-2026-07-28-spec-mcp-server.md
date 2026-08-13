---
id: 11
title: 按 2026-07-28 spec 跑通一个最小 MCP server
status: done
priority: medium
created: 2026-08-13T15:12:25.0977275+08:00
updated: 2026-08-13T15:35:23.9729662+08:00
started: 2026-08-13T15:30:21.20016+08:00
completed: 2026-08-13T15:35:23.9801321+08:00
tags:
    - spike
    - protocol
depends_on:
    - 9
class: standard
---

在 #9 锁定 spec 版本后动手，验证对新版无会话协议的真实理解。

验收：
- 实现一个最小 MCP server（含至少 1 个 tool + 1 个 resource）
- 跑在 stdio 与 Streamable HTTP 两种传输上
- 不依赖 Mcp-Session-Id，验证每请求自描述
- 正确发送 Mcp-Method / Mcp-Name 头
- 走通一次 MRTR：server 返回 input_required，client 带 inputResponses 重试
- 用本项目将来要用的 SDK 语言实现，顺带验证该 SDK 对 2026-07-28 的成熟度

产出：spikes/minimal-mcp-server/ + 一页踩坑记录

[[2026-08-13]] Thu 15:30
Worktree task/11-minimal-mcp-server. Reading ADR + TS v2 SDK, then implementing stdio + Streamable HTTP + MRTR.

[[2026-08-13]] Thu 15:35
Done by grok-dev-3. Spike at spikes/minimal-mcp-server/. TS v2.0.0: stdio + Streamable HTTP, no Mcp-Session-Id, Mcp-Method/Mcp-Name, raw MRTR input_required then inputResponses. Smoke green. Notes in spikes/minimal-mcp-server/NOTES.md.
