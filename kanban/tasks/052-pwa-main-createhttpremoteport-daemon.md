---
id: 52
title: PWA main 改用 createHttpRemotePort 对接 Daemon
status: backlog
priority: critical
created: 2026-08-13T17:33:46.2312716+08:00
updated: 2026-08-13T17:33:46.2312716+08:00
tags:
    - phase-3
    - gap
    - pwa
depends_on:
    - 48
class: standard
---

From #48: createHttpRemotePort exists but apps/pwa/src/main.ts still createInProcessPort. Two browser profiles cannot share a session.
