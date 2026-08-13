---
id: 50
title: Vite 默认用 createPiSessionFactory 跑真四工具
status: backlog
priority: critical
created: 2026-08-13T17:33:45.8914282+08:00
updated: 2026-08-13T17:33:45.8914282+08:00
tags:
    - phase-2
    - gap
    - runtime
depends_on:
    - 48
class: standard
---

From #48: createWebApp still defaults to createDemoPiFactory. Agent user path cannot read/write files or run real bash. Wire createPiSessionFactory as the Vite default; keep demo factory for tests.
