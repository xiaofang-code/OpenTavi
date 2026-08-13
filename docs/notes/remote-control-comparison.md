# 官方 Claude Remote Control vs Happy：边界对比

读本：2026-08-13  
官方文档：https://code.claude.com/docs/en/remote-control  
本机 CLI：Claude Code **2.1.228**（`claude remote-control --help`）  
Happy：源码精读见 [happy.md](./happy.md)；本机 **未安装** `happy` CLI  
未做：手机 App / `claude.ai/code` 接管、断线/休眠/多端同时在线的手测、Happy 端到端走通

结论不依赖那几项手测：协议与安全边界以官方文档 + CLI 为准。

## 三种官方入口（本机已核对）

| 入口 | 命令 | 形态 |
|------|------|------|
| Server 模式 | `claude remote-control`（`claude rc`） | **常驻 server**，当前目录可并发多会话。默认预建 1 个会话。`--spawn=same-dir\|worktree\|session`。`--spawn=session` 为经典单会话，结束即退出 |
| 交互 + 遥控 | `claude --remote-control [name]` / `--rc` | 本机仍是完整交互 TUI，同时挂到远端。可本地打字 |
| 会话内开关 | `/remote-control` / `/rc` | 已有会话中途挂上。另有设置 `remoteControlAtStartup`、`disableRemoteControl` |

其它本机可见旗标：`--name`、`--continue`、`--session-id`、`--permission-mode`、`--capacity`（默认 32）、运行中按 `w` 切换 same-dir / worktree。

前置：必须 **claude.ai 订阅登录**（`/login`），先在该目录跑过一次 `claude` 过 workspace trust。API key / Bedrock / Vertex / 自定义 `BASE_URL` **不能**开 RC（文档 + 错误表：`Remote Control is only available when using Claude via api.anthropic.com`）。

## 产品模型对照

| | 官方 RC | Happy |
|--|---------|-------|
| 执行位置 | 本机 Claude Code | 本机被包的 CLI（claude / codex / acp / …） |
| 遥控器 | **只** Claude iOS/Android + `claude.ai/code` | 自家 Expo App + Web（+ 实验 Tauri） |
| 中继 | Anthropic 云，**纯出站 HTTPS:443**，无入站端口 | 自建或公共 Happy Server（Socket.IO）。公共 relay 有过超时（#295） |
| 加密 | 官方通道；**会话 transcript 会存在 Anthropic 服务器** 做多端同步 | **E2E**：密钥在设备，中继只存密文 |
| 协议 | **不开放**第三方接入 | 开源协议 + 可自托管 |
| 谁能用 | Pro / Max / Team / Enterprise（Team/Enterprise 要 Owner 打开开关） | 有本机 daemon + 配对即可 |
| 多 Agent | 只服务 Claude Code | Claude / Codex / Gemini / agy / OpenClaw / `happy acp` |
| 本机守护 | `remote-control` server 本身就是守护 | 独立 `happy daemon` + 本机 127.0.0.1 控制口 |
| 远程起会话 | server 模式可并发 spawn（含 worktree） | daemon RPC `spawn-happy-session` |
| 权限 | 转发给远端客户端；`dialogExpiry` 默认 5m；已知 bug #60385：MCP 写工具权限在 web UI 不出现 | `canUseTool` 挂起 + 手机批准；无该回调的 backend（agy print）做不到逐工具批准 |
| 推送 | 官方 App 推送（完成 / 要决策）。细节不开放 | 权限、出错、一轮结束；`happy notify` |
| 断线 | 文档称可自动重连（有上限）；错误：`Couldn't reconnect to your Remote Control session` | offline stub + 后台重连；remote 模式会 **重启会话** |
| 多端 | 文档支持 App + 网页窗口；Simon Willison：一机同时只能跑一个 RC server（早期） | 本机按键切回 / 手机接管 |
| ToS | Agent SDK **禁止**第三方产品提供 claude.ai 登录或复用订阅额度 | 不碰 claude.ai 登录；只包本地 CLI |

## 本项目能对标什么

抄 **产品行为**，不抄官方通道：

1. 执行永远本机；远端只是窗口。
2. 三种入口：常驻 daemon（对应 `claude remote-control`）、当前会话挂遥控（`--remote-control` / `/rc`）、手机发起新会话（daemon spawn）。
3. 推送时机：卡住要批准、报错、一轮完成。
4. 权限对话框有超时（官方 5m 可当默认）。
5. 纯出站连接（本机不听公网端口）——安全叙事与 Happy E2E 可并存：本机只连自家 relay。
6. worktree / 同目录并发 spawn 是官方已经验证过的「远程起会话」形态。

Happy 侧再抄实现分层：结构化 hook（禁止 PTY）、daemon = 机器在线 + spawn、E2E、可替换 relay。见 [happy.md](./happy.md)。

## 本项目不能接入什么

- **不能**当官方 RC 的第三方客户端。协议未开放。
- **不能**在产品里做「用 claude.ai 账号登录 / 吃用户订阅额度」。SDK ToS 禁止。
- **不能**把官方 transcript 上云当自己的同步方案。我们要 E2E，中继不可读。
- **不能**依赖 API key / Bedrock / Vertex 用户「顺便」开官方 RC。他们本来就没有官方 RC；这正是自建遥控的用户。
- **不能**假设官方权限 UI 完整（#60385）。自建权限门必须覆盖 MCP 写工具。

## 推送与安全边界（怎么抄）

| 抄官方 | 抄 Happy | 自己做 |
|--------|----------|--------|
| 推送三类：批准 / 失败 / 完成 | 密文中继、设备密钥、自托管 | 事件总线 `permission_request` 阻塞 `beforeToolCall` |
| 出站-only，不在本机开公网端口 | daemon 继承用户 PATH/钥匙串 | 不绑 Anthropic 账号 |
| 对话框超时 | MRTR/会话协议与 ACP 分开 | 默认 E2E；relay 可换 |

安全底线：远端只传加密会话与控制信号；工具执行、文件、MCP 留在本机。官方把 transcript 交给 Anthropic，**我们不学这一条**。

## 对 #13 的含义

官方 RC + Happy + Happier 已经覆盖「本机执行 + 手机遥控」用户故事。自研价值不在再做一条 Claude 专用通道，而在：

- 工作台自己的 Agent（Pi）也能遥控；
- 不锁死 Anthropic 订阅；
- E2E + 自建 relay；
- 权限门覆盖 MCP 写工具。

这支持收窄控制面（选项 B）：别重做 Agent 循环，做会话事件 + 权限 + 遥控器。

## 实测缺口（若要补）

1. 装 `happy`，走一遍 QR 配对与权限弹窗。
2. 用 Pro/Max 账号跑三种 RC 入口 + 手机 / `claude.ai/code`。
3. 拔网、合盖、双端同时打字，对照重连与冲突。
4. 复现 #60385（MCP 写工具在 web UI 是否仍不弹）。

未补以上四项，不改变「不能接入官方协议、必须自建 E2E 控制面」的结论。
