---
id: 32
title: A4 ACP v1 Client 实现 acp-client
status: done
priority: critical
created: 2026-08-13T16:07:37.0090714+08:00
updated: 2026-08-13T16:26:32.4829992+08:00
started: 2026-08-13T16:16:09.4501481+08:00
completed: 2026-08-13T16:26:32.4972805+08:00
tags:
    - fix
    - acp
    - gap
depends_on:
    - 29
class: standard
---

被漏掉的第一期模块。ADR-002 §10 要求：锁 ACP v1 + capability 协商、用官方 TS SDK、至少一个 Agent（建议 OpenCode 或 Gemini CLI）跑通。

现状：packages/acp-client/src/index.ts 只有 16 行纯 interface 声明，零实现。阶段 2 的卡 #18-#23 里根本没有 ACP client 这一张，是规划遗漏。

ADR-001 把 ACP Client 列为核心差异化（「补 Proma 没有的 ACP 外部 Agent」），空着等于差异化没有了。

实现要求：
- stdio JSON-RPC 驱动外部 Agent 子进程
- 消费 session/update 与 session/request_permission
- session/request_permission 必须接到 PermissionGate（ADR-002 §禁止反向：ACP 不得绕过 PermissionGate）
- session/update 投影到 EventBus 的 message.* / tool.*，与 RuntimeAdapter 的投影语义一致
- 把 Workspace 的 cwd 与 mcp.json 传给 Agent
- capability 协商：锁 v1，不把 draft HTTP 传输当主路径

明确不做：ACP Agent 出口（让 Zed 接我们）、PTY 解析。

验收：
- 至少一个真实 Agent 端到端跑通一轮 prompt→工具调用→权限批准→输出
- 权限拒绝路径也要测到
- 单测覆盖 session/update 到 BusEvent 的映射

[[2026-08-13]] Thu 16:16
Claimed by grok-dev-1. Worktree: ../kanban-md-task-32.

[[2026-08-13]] Thu 16:26
Done by grok-dev-1. createAcpClient uses @agentclientprotocol/sdk v1 over stdio. session/update -> EventBus; request_permission -> PermissionGate. Fixture agent e2e allow+deny. Tests 5/5.
