---
id: 58
title: C5 接入 Pi Extension 机制补齐扩展点
status: done
priority: high
created: 2026-08-13T17:54:13.1317281+08:00
updated: 2026-08-13T18:19:45.0867406+08:00
started: 2026-08-13T18:08:03.5953835+08:00
completed: 2026-08-13T18:19:45.1570055+08:00
tags:
    - runtime
    - pi
    - extension
depends_on:
    - 57
class: standard
---

Pi 的核心理念是「核心小，能力靠扩展长」，它的扩展模型有三层：Skills、TypeScript Extensions、Packages。

我们目前只吸收了 Skills（#23 接到 ResourceLoader）。Extensions 这条路完全没走。

## 为什么这是真缺口

ADR-002 定的扩展点只有四个：Skills、MCP、Provider Adapter、ACP。对照建设手册 §4 的扩展四问「能否做成 Skill / MCP / Adapter / 挂事件总线」——中间缺一层。

- Skill = 行为说明书，改不了代码行为
- MCP = 连外部系统，跨进程
- Adapter = 换模型
- 事件总线 = 旁路观察

**没有一条能在进程内、用代码扩展 Agent 本身的行为**（加工具、改循环钩子、注入上下文）。Pi 的 TypeScript Extensions 正是补这个的。缺了它，任何「加一个自定义工具」的需求都只能改核心代码，违反第一天就定下的扩展原则。

## 要做的

1. 读 ../opentavi-refs/pi，搞清 Extensions 的加载机制、生命周期、能力边界（能改什么、不能改什么）
2. 判断 createAgentSession 是否已经暴露了 Extension 挂载点，还是需要走别的 API
3. 在 packages/runtime 的 RuntimeAdapter 上开出扩展位，保持 ADR-002 §4 的约束：进程内 SDK、禁止 spawn pi CLI、不自研循环
4. 与工作区绑定：扩展应该按工作区启用，和 skills/ 一个思路
5. 写一个最小示例扩展验证通路（比如注册一个自定义工具，走一遍权限门）

## 约束

- 不得绕过 PermissionGate。扩展注册的工具同样要过 beforeToolCall
- 不得让扩展 import UI（ADR-002 禁止反向）
- 若发现 Pi 的 Extension 能力与 ADR-002 的模块边界冲突，停下来提 ADR，不要私自扩大范围

## 交付

- 扩展加载能力落在 packages/runtime
- docs/extension-guide.md（骨架规划时预留过这个位置，一直是空的）写清楚：新能力该选 Skill / Extension / MCP / Adapter 中的哪一个，判据是什么
- 最小示例扩展 + 测试

## 验收

一个自定义工具通过 Extension 注册进 Agent，能被调用，且权限请求正常出现在事件总线上。

[[2026-08-13]] Thu 18:08
Claimed by grok-dev-2. Worktree: ../kanban-md-task-58. Reading Pi Extension API then wiring workspace extensions/ + sample tool through PermissionGate.

[[2026-08-13]] Thu 18:19
Done by grok-dev-2. Workspace extensions/*.ts via additionalExtensionPaths; noExtensions still skips ~/.pi. ping example + test: opentavi_ping hits PermissionGate. docs/extension-guide.md. Merged task/58-pi-extensions.
