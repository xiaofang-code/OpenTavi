---
id: 12
title: 阶段0 汇总产出 architecture-notes 一页架构笔记
status: done
priority: high
created: 2026-08-13T15:12:25.23891+08:00
updated: 2026-08-13T15:32:03.3383248+08:00
started: 2026-08-13T15:30:33.8099795+08:00
completed: 2026-08-13T15:32:03.3430202+08:00
tags:
    - research
    - deliverable
depends_on:
    - 4
    - 5
    - 6
    - 7
    - 8
    - 9
class: standard
---

阶段 0 的正式产出物，也是 #13 范围决策的输入。

必须回答四件事：
1. 工作台模块：对照 Proma 拆出本项目要有哪些模块，各自边界
2. Runtime 生命周期：一次 Agent 循环从收到用户输入到工具执行完毕，经过哪些阶段、哪些点可插拔
3. 扩展点清单：Skills / MCP / Provider Adapter / ACP 各自负责什么，新能力该往哪挂
4. 远程事件接口：为了阶段 3 能挂上 daemon/bridge，会话事件总线至少要暴露哪些事件（消息、工具状态、权限请求）

另需明确列出：
- 哪些能力直接依赖 Pi / ACP 现成实现，哪些必须自研（这是 #13 的直接依据）
- 阅读过程中发现的与建设手册不符之处，逐条订正

产出：docs/architecture-notes.md（控制在一页密度，不要写成流水账）

[[2026-08-13]] Thu 15:30
Claimed by grok-dev-1. Worktree: ../kanban-md-task-12. Synthesizing existing notes.

[[2026-08-13]] Thu 15:32
Done by grok-dev-1. docs/architecture-notes.md answers workbench modules, runtime lifecycle, extension points, remote events, Pi/ACP vs custom, and handbook corrections. Input for #13.
