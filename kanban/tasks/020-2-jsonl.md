---
id: 20
title: 阶段2：会话 JSONL 持久化与恢复
status: backlog
priority: high
created: 2026-08-13T15:34:57.6414151+08:00
updated: 2026-08-13T15:34:57.6414151+08:00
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
