---
id: 51
title: Chat 多模型选择与密钥未配置时的可见失败
status: done
priority: high
created: 2026-08-13T17:33:46.0590566+08:00
updated: 2026-08-13T17:45:26.7886475+08:00
started: 2026-08-13T17:38:14.474711+08:00
completed: 2026-08-13T17:45:26.8034533+08:00
tags:
    - phase-2
    - gap
    - chat
depends_on:
    - 48
class: standard
---

From #48: createEnvPiChatStream takes available[0]; no UI model picker; missing OPENAI/ANTHROPIC keys still returns HTTP 200.

[[2026-08-13]] Thu 17:39
Claimed by grok-dev-2. Worktree: ../kanban-md-task-51. GET /api/models + 400 when no provider; UI shows picker or missing-key message.

[[2026-08-13]] Thu 17:45
Done by grok-dev-2. GET /api/models; POST /chat returns 400 without keys; UI picker + missing-key hint. Merged task/51-chat-models.
