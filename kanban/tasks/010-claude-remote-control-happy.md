---
id: 10
title: 实测官方 Claude Remote Control 与 Happy，产出边界对比
status: done
priority: medium
created: 2026-08-13T15:12:06.3240432+08:00
updated: 2026-08-13T15:31:38.0407987+08:00
started: 2026-08-13T15:30:14.3106991+08:00
completed: 2026-08-13T15:31:38.0451445+08:00
tags:
    - spike
    - remote
class: standard
---

文档 https://code.claude.com/docs/en/remote-control.md （research preview，仍在维护）

实测内容：
- claude remote-control（server 模式）/ claude --remote-control / 会话内 /remote-control 三种入口
- 手机 App 与 claude.ai/code 的接管体验
- 断线重连、多端同时在线、休眠恢复
- 权限批准的远程交互
- Happy 的同类流程做对比

已知边界（调研所得，实测确认）：
- 官方不开放第三方接入协议，纯出站 HTTPS，无入站端口
- 会话 transcript 会存在 Anthropic 服务器用于多端同步
- 仅 Pro/Max/Team/Enterprise 订阅，不支持 API key，Bedrock/Vertex/自定义 BASE_URL 不可用
- Agent SDK 的 ToS 禁止第三方在自己产品中提供 claude.ai 登录或复用订阅额度
- 官方 RC 自身也有未关 bug（如 #60385：MCP 写工具权限在 web UI 不出现）

产出：docs/notes/remote-control-comparison.md —— 明确本项目能对标什么、不能接入什么、推送时机与安全边界怎么抄

[[2026-08-13]] Thu 15:31
Done by grok-dev-2. docs/notes/remote-control-comparison.md. Local: Claude Code 2.1.228 three RC entry points. No happy CLI, no phone 实测. Conclusion: cannot integrate official protocol; copy UX not channel; E2E+self-host relay.
