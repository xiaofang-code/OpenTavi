---
id: 6
title: 精读 OpenHands：Agent/Runtime/State 分层
status: done
priority: high
created: 2026-08-13T15:12:05.7633927+08:00
updated: 2026-08-13T15:30:03.914446+08:00
started: 2026-08-13T15:25:07.0118172+08:00
completed: 2026-08-13T15:30:03.9262102+08:00
tags:
    - research
class: standard
---

仓库 https://github.com/OpenHands/OpenHands （MIT。注意：已于 2025-10 从 All-Hands-AI org 转移，旧路径会跳转）
文档 https://docs.openhands.dev

阅读重点：
- Agent 只产出下一步 Action 的设计
- Runtime 真正执行（命令/文件/浏览器）的边界
- State / EventStream：历史与状态外置
- Sandbox 执行隔离

产出：docs/notes/openhands.md，重点回答「推理与执行如何彻底拆开，事件流接口长什么样」——直接服务于后续的会话事件总线设计

[[2026-08-13]] Thu 15:27
Worktree task/6-openhands-agent-runtime-state created. Reading V0 EventStream (0.51) + V1 software-agent-sdk Agent/EventLog/Workspace. Writing docs/notes/openhands.md.

[[2026-08-13]] Thu 15:30
Done by grok-dev-3. Notes at docs/notes/openhands.md. Covers V0 EventStream (add_event/subscribe/search_events/latest_event_id) and V1 EventLog + confirmation gate. Branch task/6-openhands-agent-runtime-state merged to main.
