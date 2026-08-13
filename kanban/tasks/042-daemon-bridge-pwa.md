---
id: 42
title: 接通 Daemon-Bridge-PWA 双端遥控
status: backlog
priority: high
created: 2026-08-13T16:28:03.7158382+08:00
updated: 2026-08-13T16:28:03.7158382+08:00
tags:
    - phase-3
    - gap
depends_on:
    - 39
class: standard
---

From #39 acceptance. Wire apps/pwa RemotePort to packages/bridge + packages/daemon so two browser profiles can share a session, send messages, and approve/deny. Do not fake with in-process port.
