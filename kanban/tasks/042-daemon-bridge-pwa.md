---
id: 42
title: 接通 Daemon-Bridge-PWA 双端遥控
status: done
priority: high
created: 2026-08-13T16:28:03.7158382+08:00
updated: 2026-08-13T16:32:09.9049881+08:00
started: 2026-08-13T16:28:36.4222569+08:00
completed: 2026-08-13T16:32:09.9172885+08:00
tags:
    - phase-3
    - gap
depends_on:
    - 39
class: standard
---

From #39 acceptance. Wire apps/pwa RemotePort to packages/bridge + packages/daemon so two browser profiles can share a session, send messages, and approve/deny. Do not fake with in-process port.

[[2026-08-13]] Thu 16:32
Done by grok-dev-2. Daemon GET /events + POST /inject use Bridge envelopes. Two HTTP clients share a session; wire payload not in plaintext. PWA createHttpRemotePort. Merged task/42-daemon-pwa-wire.
