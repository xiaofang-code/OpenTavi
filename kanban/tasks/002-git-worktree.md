---
id: 2
title: 初始化 git 仓库并验证 worktree 认领工作流
status: in-progress
priority: critical
created: 2026-08-13T15:11:09.1911261+08:00
updated: 2026-08-13T15:15:40.955749+08:00
started: 2026-08-13T15:13:38.7427496+08:00
tags:
    - infra
claimed_by: grok-dev-1
claimed_at: 2026-08-13T15:15:40.956478+08:00
class: standard
---

当前项目目录不是 git 仓库，AGENTS.md 第4条要求「认领后必须创建独立 git worktree」无法执行。

验收：
- git init 完成，.gitignore 覆盖 kanban/.lock 等运行时文件
- 首次提交包含 AGENTS.md / CLAUDE.md / agent-workbench-foundation-guide.md / kanban/
- 实际跑一次 kanban-md pick --claim <agent-id> --move in-progress + git worktree add，验证认领工作流可用
- 若 worktree 与 kanban 目录冲突（多 worktree 共享看板），在此卡记录处理方式

[[2026-08-13]] Thu 15:15
bootstrap: claimed as grok-dev-1; repo has no .git yet so board-home git init is required before worktree. Next: fix .gitignore (currently ignores entire kanban/), init repo, first commit, then worktree add.
