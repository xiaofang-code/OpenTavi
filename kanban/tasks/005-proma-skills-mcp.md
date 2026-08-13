---
id: 5
title: 精读 Proma 源码：工作区/Skills/MCP/主进程服务拆分
status: done
priority: high
created: 2026-08-13T15:12:05.6377031+08:00
updated: 2026-08-13T15:27:24.0549257+08:00
started: 2026-08-13T15:23:38.7594034+08:00
completed: 2026-08-13T15:27:24.0598322+08:00
tags:
    - research
class: standard
---

仓库 https://github.com/proma-ai/Proma （AGPL-3.0，2026-05-25 由 Apache/MIT 切换）
官网 https://proma.cool

关键背景：Proma 的 agent runtime 直接使用 @earendil-works/pi-*，即「Pi runtime + Electron 壳」。本项目同为 AGPL，可自由阅读与借鉴源码（需保留 attribution）。

阅读重点：
- 工作区：每项目独立 Skills / MCP / 文件根 / 配置的实现
- Chat vs Agent 两种模式的职责边界
- 本地存储：~/.proma/ 的 JSON/JSONL 布局
- apps/electron/src/main/lib/ 主进程服务拆分（orchestrator / workspace / session / memory / browser）
- Pi runtime 的接入方式

产出：docs/notes/proma.md

[[2026-08-13]] Thu 15:24
Claimed by grok-dev-1. Worktree: ../kanban-md-task-5 branch task/5-proma-skills-mcp. Reading Proma source.

[[2026-08-13]] Thu 15:27
Done by grok-dev-1. Notes at docs/notes/proma.md. Read Proma config-paths, workspace-manager, orchestrator, pi-agent-adapter, pi-mcp-tools. Merged task/5-proma-skills-mcp.
