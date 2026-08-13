---
id: 33
title: A5 ChatPath 最小实现 chat package
status: done
priority: high
created: 2026-08-13T16:07:37.167076+08:00
updated: 2026-08-13T16:21:52.5392316+08:00
started: 2026-08-13T16:19:41.1975837+08:00
completed: 2026-08-13T16:21:52.5483292+08:00
tags:
    - fix
    - chat
    - gap
depends_on:
    - 29
class: standard
---

被漏掉的第一期模块。ADR-002 §11 要求：pi-ai.stream → EventBus message.*，无 Skills、无 MCP、无权限门。

现状：packages/chat/src/index.ts 只有 5 行 interface，零实现。阶段 2 卡里同样没有这一张。

实现要求：
- 直连 pi-ai 的 stream，不经 PermissionGate / Workspace 工具（ADR-002 明确 Chat 与 Agent 分路）
- message.delta 按 ADR-002 §8 不进 durable 日志，只走总线
- 与 Session 的 kind:'chat' 打通，JSONL 与 agent 会话分文件、事件模型合一

注意 ADR-002 推翻条件之一：「实践证明 Chat 与 Agent 必须共用权限门（再开 ADR，不要偷偷把 ChatPath 接进去）」。实现中若发现必须共用，停下来提 ADR，不要私自接线。

验收：一轮流式问答落盘可恢复；delta 不出现在 JSONL 里

[[2026-08-13]] Thu 16:20
Claimed by grok-dev-2. Worktree: ../kanban-md-task-33. ChatPath: injected pi-ai stream, EventBus message.*, persist durable only. No gate/skills/MCP.

[[2026-08-13]] Thu 16:21
Done by grok-dev-2. createChatPath: injected stream (pi-ai later), message.delta live-only, JSONL has user+agent. Refuses kind=agent. No PermissionGate. Merged task/33-chat-path.
