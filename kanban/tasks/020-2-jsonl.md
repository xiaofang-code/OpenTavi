---
id: 20
title: 阶段2：会话 JSONL 持久化与恢复
status: done
priority: high
created: 2026-08-13T15:34:57.6414151+08:00
updated: 2026-08-13T15:53:12.7766143+08:00
started: 2026-08-13T15:48:03.8019344+08:00
completed: 2026-08-13T15:53:12.783127+08:00
tags:
    - phase-2
    - session
depends_on:
    - 13
    - 14
    - 15
class: standard
---

会话索引 + 每会话 JSONL。与 #16 事件总线共用类型。验收：重启后按 session id 恢复。

[[2026-08-13]] Thu 15:48
Claimed by grok-dev-1. Worktree: ../kanban-md-task-20.

[[2026-08-13]] Thu 15:53
Done by grok-dev-1. @opentavi/session JSONL + index. resume hydrates EventBus. Tests: restart by id. Merged with #18 EventBus.
