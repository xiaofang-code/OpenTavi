---
id: 17
title: 权限门 permission gate 与工具批准状态机设计
status: done
priority: high
created: 2026-08-13T15:13:23.6311042+08:00
updated: 2026-08-13T15:46:27.9630223+08:00
started: 2026-08-13T15:44:22.8497125+08:00
completed: 2026-08-13T15:46:27.9696105+08:00
tags:
    - design
    - security
depends_on:
    - 14
class: standard
---

调研判定这是最容易被低估的三块工作量之一，必须当成一等模块设计，不能当成 UI 弹窗。

设计内容：
- 状态机：请求 → 等待 → 批准/拒绝/超时 → 执行/取消，含跨会话恢复后的悬挂请求处理
- 权限粒度：单次 / 本会话记住 / 永久白名单 / 按工具 / 按路径
- 危险操作分级：写文件、执行命令、网络访问、MCP 写工具
- 批准来源可插拔：本机 UI（本期）/ 远程设备（阶段3）走同一状态机
- 超时与默认拒绝策略

必须处理的已知坑：
- 官方 RC 存在「MCP 写工具权限在 web UI 不出现」的未关 bug(#60385)——枚举权限点时不要漏 MCP 工具
- 用户默认批准率极高，UI 必须让危险操作显著区别于常规操作，否则权限门形同虚设
- 不要走 --dangerously-skip-permissions 这条捷径，会让整个模块失去意义

产出：packages/agent-runtime 的权限接口定义 + docs/design/permission-gate.md

[[2026-08-13]] Thu 15:44
Claimed by grok-dev-2. Worktree: ../kanban-md-task-17. Designing PermissionGate state machine (ADR-002) in docs/design to avoid #15 package collision.

[[2026-08-13]] Thu 15:46
Done by grok-dev-2. PermissionGate: always/never/confirm_risky; MCP write never skipped; timeout=deny 5m; restore hanging; allow_session. Spec+impl: docs/design/permission-gate.md|.mjs|.test.mjs. Merged task/17-permission-gate.
