---
id: 26
title: 阶段3：Bridge 密文收发
status: backlog
priority: high
created: 2026-08-13T15:34:58.7406814+08:00
updated: 2026-08-13T15:34:58.7406814+08:00
tags:
    - phase-3
    - remote
    - bridge
depends_on:
    - 13
    - 16
    - 17
class: standard
---

订阅事件总线，加密外送；注入 user.message 与 permission.resolved。中继不可解密。第一期允许 TLS 过渡，完整 E2E 可后置。
