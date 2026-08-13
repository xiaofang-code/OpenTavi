---
id: 44
title: A15 把 ChatPath 接到真实 pi-ai 并在 UI 提供 Chat 模式
status: done
priority: high
created: 2026-08-13T16:34:46.7271447+08:00
updated: 2026-08-13T17:01:53.9816968+08:00
started: 2026-08-13T16:54:29.0184865+08:00
completed: 2026-08-13T17:01:53.9924543+08:00
tags:
    - fix
    - chat
    - gap
class: standard
---

A10: no multi-model chat user path. Inject pi-ai.stream into createChatPath and add Chat vs Agent switch in apps/web. Chat must refuse agent sessions.

[[2026-08-13]] Thu 17:01
createPiChatStream wraps pi-ai.stream (faux-tested). Web has Chat/Agent switch; /api/sessions/:id/chat refuses agent kind. Merged task/44-chatpath-pi-ai.
