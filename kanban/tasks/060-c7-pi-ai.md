---
id: 60
title: C7 本机设置落盘 pi-ai 密钥与模型目录
status: done
priority: high
created: 2026-08-13T18:07:40.7304209+08:00
updated: 2026-08-13T18:30:15.0111205+08:00
started: 2026-08-13T18:09:48.5652181+08:00
completed: 2026-08-13T18:30:14.8597452+08:00
tags:
    - phase-2
    - settings
    - chat
class: standard
---

From #57 harvest. Chat/Agent still read process env. Dogfood D2/D8 need a settings file + pi-ai credential store so users do not export keys in the shell. Do not invent a provider layer.

[[2026-08-13]] Thu 18:10
Claimed by grok-dev-1. Worktree: ../kanban-md-task-60.

[[2026-08-13]] Thu 18:22
Tests 12/12 green. Fixing TS2783 (version spread overwrite) then typecheck.

[[2026-08-13]] Thu 18:30
Merged via merge-verified. settings.json + AES-GCM credentials.json in ~/.opentavi; FileCredentialStore wired into createEnvPiChatStream; Settings UI + GET/PUT /api/settings + PUT /api/credentials. No new provider layer.
