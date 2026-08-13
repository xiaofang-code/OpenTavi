---
id: 40
title: A12 ADR-003 v0.1 完成定义与 dogfooding 计划
status: done
priority: high
created: 2026-08-13T16:08:36.0674335+08:00
updated: 2026-08-13T16:54:23.8851903+08:00
started: 2026-08-13T16:51:18.1578895+08:00
completed: 2026-08-13T16:54:23.8986303+08:00
tags:
    - decision
    - adr
depends_on:
    - 38
    - 39
class: standard
---

在 A10/A11 拿到真实验收结果之后写，不要提前。

要回答：
1. v0.1 的完成定义（Definition of Done）——什么状态算「可以每天用」，不是「demo 能跑」
2. dogfooding 计划：用 OpenTavi 开发 OpenTavi。这是唯一能暴露真实缺陷的方式，也是 ADR-001 选 C（保留工作台产品）的兑现
3. 阶段 4 的扩展性检验：按建设手册 §4，每加一个功能先问「能否做成 Skill / MCP / Adapter / 挂事件总线」。挑 2-3 个真实功能验证这四问是否真的成立，不成立说明扩展点设计有问题
4. 已知不做清单的复审：ADR-002 §第一期明确不做 那 8 条，哪些到期该重开

输入材料：A10/A11 的实测结果、A4 ACP 跑通的真实体验、docs/notes/remote-control-comparison.md 的边界对比。

产出：docs/adr/003-v0.1-done.md

[[2026-08-13]] Thu 16:54
Wrote docs/adr/003-v0.1-done.md. v0.1 = 5-day dogfood on this repo, not demo-green. Keep all 8 won't-do items. Merged task/40-adr-003-v0.1.
