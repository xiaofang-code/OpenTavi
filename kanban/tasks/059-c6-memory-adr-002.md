---
id: 59
title: C6 补建 Memory 模块 ADR-002 遗漏
status: done
priority: high
created: 2026-08-13T17:54:13.3023302+08:00
updated: 2026-08-13T18:15:05.3603566+08:00
started: 2026-08-13T18:08:13.4511149+08:00
completed: 2026-08-13T18:15:05.3802086+08:00
tags:
    - memory
    - gap
    - adr
depends_on:
    - 57
class: standard
---

建设手册 §0 把「记忆」列为工作台的 P0 能力（对话、工作区、文件、Skills、MCP、记忆、多模型入口）。Proma 的主进程服务拆分里也有独立的 memory 服务。

但 ADR-002 的 10 个模块里没有 Memory，只在 Workspace 职责那行提了半句「记忆文件」，既无接口契约、也无第一期范围。这是规划遗漏，不是有意排除——Memory 不在「第一期明确不做」的 8 条清单里。

## 第一步：补 ADR，不要直接写代码

ADR-002 是模块契约的唯一真相源，往里加模块必须走 ADR。选一种：
- 修订 ADR-002，把 Memory 补成第 11 个模块
- 或开 ADR-004 单独定义

必须定清楚（对照 ADR-002 其他模块的写法）：职责、第一期范围、依赖方向、接口签名。

## 设计要点

参考 ../opentavi-refs/Proma 的 memory 服务实现，以及建设手册「状态外置」原则。

需要回答的问题：
1. 记忆的粒度：按工作区？按会话？跨工作区的全局记忆要不要
2. 谁写入：Agent 自主写，还是用户显式写，还是两者
3. 怎么注入：作为 system prompt 的一部分，还是作为可检索资源交给 Pi ResourceLoader
4. 与 AGENTS.md 的关系：AGENTS.md 已经是一种项目级记忆，Memory 模块和它是什么分工，别做重复的东西
5. 落盘格式：按状态外置原则用文件，与 session JSONL 一致的思路
6. 会不会泄密：ADR-002 §8 规定 BusEvent 禁止明文密钥，记忆文件同样要有边界

## 依赖方向

按 ADR-002 的图，Memory 应该在编排层，与 Workspace 平级，被 RuntimeAdapter 使用。不得反向 import UI。

## 交付

- ADR（修订 002 或新开 004）
- packages/memory 实现
- 与 RuntimeAdapter 的接线
- 测试

## 验收

Agent 能读到记忆并影响输出；记忆可跨会话保留；关掉重开后仍在。

[[2026-08-13]] Thu 18:15
ADR-004: per-workspace MEMORY.md + Skill. packages/memory persist/append/scrub. RuntimeAdapter adds skillPath. Host wired. Merged task/59-memory-module.
