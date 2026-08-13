---
id: 36
title: A9 仓库卫生 gitignore 与待提交变更
status: done
priority: medium
created: 2026-08-13T16:07:37.6256662+08:00
updated: 2026-08-13T16:33:18.3446508+08:00
started: 2026-08-13T16:32:18.9399308+08:00
completed: 2026-08-13T16:33:18.3554265+08:00
tags:
    - debt
    - infra
class: standard
---

git status 当前有未处理项：

已修改未提交：AGENTS.md、CLAUDE.md、kanban/activity.jsonl
未跟踪：.agents/ .claude/ .cursor/ .grok/ .specify/

要做的：
- 决定 agent 工具目录的去留：.claude/ 与 .agents/ 里的 SKILL.md 是团队共享资产（kanban-md / kanban-based-development / speckit 等），可能应该提交；.grok/ .cursor/ 可能是个人环境。逐个判断，不要一刀切 ignore
- .specify/ 含脚本与模板，判断是否项目资产
- .gitignore 补齐决定 ignore 的部分
- 提交 AGENTS.md / CLAUDE.md 的改动（连续开发规则已更新但没进版本库）

验收：git status 干净；新 clone 的人拿到的 agent 配置与当前开发机一致

[[2026-08-13]] Thu 16:33
Done by grok-dev-2. Tracked .agents/.claude/.cursor/.grok/.specify as team skills. .trinity stays ignored. AGENTS.md already on main. Left docs/architecture.md untracked (not this card). Merged task/36-repo-hygiene.
