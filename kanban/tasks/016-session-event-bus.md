---
id: 16
title: 会话事件总线接口定义 session event bus
status: done
priority: high
created: 2026-08-13T15:13:23.4160574+08:00
updated: 2026-08-13T15:44:14.5068871+08:00
started: 2026-08-13T15:40:46.7330976+08:00
completed: 2026-08-13T15:44:14.5148797+08:00
tags:
    - design
    - remote
depends_on:
    - 14
class: standard
---

远程控制（阶段3）的前置条件。本期只定义接口 + 最简实现，不做远程。

参考 OpenHands 的 EventStream（见 #6 笔记）。

至少要暴露且可订阅：
- 消息事件：用户输入、模型输出（含流式增量）
- 工具事件：调用开始 / 参数 / 结果 / 失败
- 权限事件：权限请求发起、批准、拒绝、超时
- 会话生命周期：创建、恢复、fork、结束

设计约束（来自远程控制调研，现在不满足将来会返工）：
- 事件必须可从任意断点重放，支持断线后按 offset 续订（官方 RC 约10分钟断网即超时退出，Happy 因 relay 超时被迫自托管）
- 事件可注入：远程端要能反向发消息与批准，不能只读
- 事件体不得携带明文密钥；为将来 E2E 加密预留信封结构
- 不要绑定传输层，本期进程内实现，将来直接挂 daemon/bridge

产出：packages/session 的事件类型定义 + 一页设计说明

[[2026-08-13]] Thu 15:42
Claimed by grok-dev-2. Worktree: ../kanban-md-task-16. Implementing ADR-002 EventBus in-process (replay + inject + redact). Landing in docs/design to avoid colliding with #15 packages/event-bus stubs.

[[2026-08-13]] Thu 15:44
Done by grok-dev-2. ADR-002 EventBus: publish/subscribe(fromSeq)/get; delta not durable; secrets redacted; {enc,kid} envelope reserved. Spec+impl: docs/design/event-bus.md|.mjs|.test.mjs (move to packages/event-bus after #15). Merged task/16-session-event-bus.
