---
id: 2
title: 初始化 git 仓库并验证 worktree 认领工作流
status: done
priority: critical
created: 2026-08-13T15:11:09.1911261+08:00
updated: 2026-08-13T15:18:46.1523987+08:00
started: 2026-08-13T15:13:38.7427496+08:00
completed: 2026-08-13T15:18:46.1566803+08:00
tags:
    - infra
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

[[2026-08-13]] Thu 15:18
Worktree vs shared board: board home is the only live board. Always run kanban-md from OpenTavi, or use --dir C:\users\Administrator\Documents\roy\OpenTavi\kanban from a worktree. Worktree copies of kanban/ are stale; on Windows autocrlf they are also CRLF and unreadable. .gitattributes now forces kanban/** eol=lf.

[[2026-08-13]] Thu 15:18
Done by grok-dev-1. git init -b main. .gitignore ignores kanban/.lock only (not whole kanban/). First commit 61ef687 has AGENTS.md CLAUDE.md agent-workbench-foundation-guide.md kanban/. worktree: ../kanban-md-task-2 branch task/2-init-git-worktree merged to main as c684359 (.gitattributes LF). pick already ran for this card; do not pick another task to re-verify.
