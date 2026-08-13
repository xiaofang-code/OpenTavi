---
id: 7
title: 精读 Happy：daemon / CLI wrapper / E2E / 权限流
status: done
priority: high
created: 2026-08-13T15:12:05.8932517+08:00
updated: 2026-08-13T15:28:25.1588665+08:00
started: 2026-08-13T15:26:16.4300171+08:00
completed: 2026-08-13T15:28:25.163421+08:00
tags:
    - research
    - remote
class: standard
---

仓库 https://github.com/slopus/happy （MIT，约23k star，2026-08-10 仍在提交）
官网 https://happy.engineering

阅读重点：
- CLI wrapper：如何包住现有 CLI 而不重写 Agent
- Daemon：本机常驻 + 远程 spawn 会话
- E2E 加密：密钥留设备、中继只传密文
- 推送 + 权限批准流
- 断线重连与会话恢复

已知踩坑（调研所得，验证时留意）：
- 纯 PTY 劫持是下策（闪烁、手机键位、复制粘贴差），Happy 工程师复盘正是因此转向 structured client
- 官方结构化出口是 --output-format stream-json + control_request/can_use_tool
- Happy 公共 relay 曾大面积超时(issue #295)，逼出自托管需求

参考对照 Happier https://github.com/happier-dev/happier （MIT，Happy 贡献者分叉，多 agent + 可自托管）

产出：docs/notes/happy.md

[[2026-08-13]] Thu 15:26
Claimed by grok-dev-2. Worktree: ../kanban-md-task-7 branch task/7-happy-notes. Cloning slopus/happy.

[[2026-08-13]] Thu 15:28
Done by grok-dev-2. Notes: docs/notes/happy.md. Wrapper must use structured SDK not PTY. Daemon = machine presence + spawn. E2E keys on device. Permission = canUseTool hang + mobile resolve. Self-host relay required.
