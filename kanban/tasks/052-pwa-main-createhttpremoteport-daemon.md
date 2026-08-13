---
id: 52
title: PWA main 改用 createHttpRemotePort 对接 Daemon
status: done
priority: critical
created: 2026-08-13T17:33:46.2312716+08:00
updated: 2026-08-13T17:43:10.7088795+08:00
started: 2026-08-13T17:36:25.8388092+08:00
completed: 2026-08-13T17:43:10.7285692+08:00
tags:
    - phase-3
    - gap
    - pwa
depends_on:
    - 48
class: standard
---

From #48: createHttpRemotePort exists but apps/pwa/src/main.ts still createInProcessPort. Two browser profiles cannot share a session.

[[2026-08-13]] Thu 17:36
Claimed by grok-dev-1. Worktree: ../kanban-md-task-52.

[[2026-08-13]] Thu 17:43
Done by grok-dev-1. PWA main uses createHttpRemotePort; fetches /key from ?daemon= or http://127.0.0.1:8787. createInProcessPort left for tests only. SessionKey.key is Uint8Array for browser.
