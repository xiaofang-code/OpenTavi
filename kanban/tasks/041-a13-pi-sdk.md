---
id: 41
title: A13 真实接入 Pi：安装 SDK 并核对事件名
status: done
priority: critical
created: 2026-08-13T16:10:26.6283567+08:00
updated: 2026-08-13T16:29:55.6782781+08:00
started: 2026-08-13T16:17:42.7875844+08:00
completed: 2026-08-13T16:29:55.6894443+08:00
tags:
    - fix
    - runtime
    - pi
    - gap
    - blocker
depends_on:
    - 29
class: standard
---

ADR-001 的核心决策是「Runtime 收窄到 Pi」，但 Pi 从未安装过。

证据：
- node_modules/@earendil-works 不存在
- packages/runtime/package.json 把 @earendil-works/pi-coding-agent 声明为 optional peerDependency
- packages/runtime/src/pi-coding-agent.d.ts 是 6 行手写 ambient declaration，假装该模块存在
- loadCreateAgentSession() 在 import 失败时 catch { return null }，静默返回 null，不报错不告警
- 测试注入 fake PiSessionFactory，所以 33 个测试全绿也证明不了 Pi 能用

适配器本身写得不错（依赖注入、事件投影、beforeToolCall 接 PermissionGate 都对），问题是底下没有 Pi。#21「嵌入 Pi createAgentSession」标记 done 属于形状 done、功能没 done。

最高风险项：packages/runtime/src/index.ts 的 PI_TO_BUS 映射表把 Pi 事件名写成 agent_start / message_update / text_delta / tool_execution_start / tool_execution_end 等。这些名字**从未对着真实 Pi 验证过**，是照文档或推测写的。若名字对不上，projectPiEvent 会全部返回 null，总线上一个事件都没有，而现有测试结构上不可能发现——fake factory 发什么测试就收什么。

要做的：
1. 真实安装 @earendil-works/pi-ai + pi-agent-core + pi-coding-agent（已核实 npm 上 0.84.1 存在），删除手写 d.ts
2. 对着真实 SDK 核对并订正 PI_TO_BUS 的每一个事件名，不确定的用实际运行打印出来
3. loadCreateAgentSession 的静默 catch 改为区分「未安装」与「加载失败」，未安装要有明确报错
4. 补一个不依赖 fake factory 的集成测试：真实 createAgentSession 跑一轮，断言总线上确实出现 message.* 与 tool.*
5. 确认 peerDependency 是否应改为 dependency（ADR-002 §4 要求进程内 SDK，不是可选增强）

验收：真实 Pi 跑通一轮 prompt → 工具调用 → 权限拦截 → 输出，总线事件齐全。

阻塞 A10 阶段2 验收——Pi 不通则「多模型对话可用」「Agent 能读改文件执行命令」「能加载 Skill」三条验收标准全部不成立。

[[2026-08-13]] Thu 16:29
Done by grok-dev-3. Installed pi-ai/pi-agent-core/pi-coding-agent 0.84.1 as real deps. PI_TO_BUS matches AgentEvent (message_update + nested text_delta; tool_execution_end+isError). loadCreateAgentSession throws PiSdkNotInstalledError vs PiSdkLoadError. Integration tests: real createAgentSession + scripted stream, permission deny on bash. Deleted handwritten d.ts.
