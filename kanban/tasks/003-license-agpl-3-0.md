---
id: 3
title: 落盘 LICENSE(AGPL-3.0) 并记录合规要点
status: done
priority: high
created: 2026-08-13T15:12:05.3671775+08:00
updated: 2026-08-13T15:18:55.897932+08:00
started: 2026-08-13T15:14:11.6903063+08:00
completed: 2026-08-13T15:18:55.9038071+08:00
tags:
    - infra
    - legal
depends_on:
    - 2
class: standard
---

产品确定采用 AGPL-3.0。

验收：
- 仓库根目录放置完整 AGPL-3.0 LICENSE 文件，README 声明协议
- 产出 docs/licensing.md 记录合规要点：
  - AGPL §13 网络条款：远程用户通过网络与程序交互即触发源码提供义务。本项目远程控制面（阶段3）正是该形态，一旦对外提供 relay/托管必须向远程用户提供对应源码
  - 引用/借鉴 Proma(AGPL-3.0) 代码时保留版权声明与 attribution
  - 依赖清单的协议兼容性核查（Pi/OpenHands/OpenCode/Happy 均 MIT，可被 AGPL 吸收；注意 Agent Kanban 是 FSL-1.1-ALv2，不可直接吸收）
  - 明确：选择 AGPL 后本项目无法闭源商业化，如需保留该选项须走 CLA/双许可

[[2026-08-13]] Thu 15:14
Claimed by grok-dev-2. Board home has no .git yet; blocked on #2 (git init + worktree workflow). Will create worktree once #2 lands; not initializing git here.

[[2026-08-13]] Thu 15:16
Worktree created: ../kanban-md-task-3 on branch task/3-license-agpl-3-0 (from main 61ef687). Implementing LICENSE + README + docs/licensing.md in the worktree only.

[[2026-08-13]] Thu 15:18
Done by grok-dev-2. Root LICENSE is full AGPL-3.0 (661 lines). README declares the license. docs/licensing.md records §13 network clause, Proma attribution, MIT deps vs Agent Kanban FSL-1.1-ALv2, and no closed-source commercialization without CLA/dual-license. Merged to main (719f8ed / 439fbe5) via branch task/3-license-agpl-3-0.
