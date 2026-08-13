---
id: 24
title: 阶段3：本机 Daemon 与会话注册
status: done
priority: high
created: 2026-08-13T15:34:58.2644139+08:00
updated: 2026-08-13T15:55:21.3274516+08:00
started: 2026-08-13T15:52:48.749472+08:00
completed: 2026-08-13T15:55:21.3352169+08:00
tags:
    - phase-3
    - remote
    - daemon
depends_on:
    - 13
    - 16
class: standard
---

本机常驻、单实例、本机控制口、会话登记、远程 spawn。执行仍在本机。对标 Happy daemon，不走 launchd 丢钥匙串的坑。

[[2026-08-13]] Thu 15:55
Done by grok-dev-3. @opentavi/daemon: single-instance lock, 127.0.0.1 /status /list /spawn-session /stop-session, state in ~/.opentavi. No launchd. Tests green.
