# Happy 精读：daemon / CLI wrapper / E2E / 权限流

来源：https://github.com/slopus/happy（MIT，读本 2026-08-13 浅克隆 `main`）  
官网：https://happy.engineering  
对照：Happier https://github.com/happier-dev/happier（同许可分叉，强调多客户端 / 多 Agent / 自托管）

产品一句话：**Agent 仍在本机跑，手机/Web 只当 E2E 加密遥控器。** 不重写 Claude/Codex，包一层。

## 组件

| 包 | 职责 |
|----|------|
| `packages/happy-cli` | 本机入口：`happy` / `happy codex` / `happy acp …`；daemon；各 Agent runner |
| `packages/happy-app` | Expo 手机 + Web（另有 Tauri 桌面） |
| `packages/happy-server` | Fastify + Socket.IO；存密文；不解密内容 |
| `packages/happy-agent` | 只控制、不本地跑 Agent（create / send / monitor） |
| `packages/happy-wire` | 共享协议类型 |
| `packages/codium` | 实验性 Electron 桌面壳 |

本机状态在 `~/.happy`：`settings.json`、`access.key`、`daemon.state.json`、`logs/`。可用 `HAPPY_SERVER_URL` 指到自建 relay。

## CLI wrapper：包现有 CLI，不重写 Agent

两条路径，**结构化那条才是正解**：

| 路径 | 实现 | 评价 |
|------|------|------|
| 本地交互 | 早期 `interactive.ts` + **PTY**（`node-pty`）+ 盯 session 文件 | 官方内部已标 **LIKELY DEPRECATED**。PTY 闪烁、手机键位、复制粘贴都差 |
| 远程 / 现行 | `claudeRemote.ts` 走 **Claude Agent SDK `query()`**，`canCallTool` 挂钩 | 结构化事件，权限可拦截 |

Claude 官方结构化出口：`--output-format stream-json` + `control_request` / `can_use_tool`。Happy 远程模式直接用 SDK 回调，等价于吃这条流，而不是解析 TTY。

Codex 走 `codexAppServerClient`（app-server JSON-RPC），Gemini/agy/OpenClaw/ACP 各有 `*Backend`。公共抽象在 `src/agent/core/AgentBackend.ts`。

**对本项目：** 包第三方 CLI 必须用对方的 structured API。Pi 对应的是 `createAgentSession` + `beforeToolCall`，不是 spawn `pi` 再抢 PTY。版本追逐（SDK / CLI 旗标变更）是建设手册说的「最容易低估的工作量」。

## Daemon：本机常驻 + 远程 spawn

`packages/happy-cli/src/daemon/`：

1. `happy` 启动时 `ensureDaemonRunning`；也可 `happy daemon start/stop/status`。
2. 单实例锁 + `daemon.state.json`（PID、本机控制端口、CLI 版本）。
3. 本机 HTTP 控制面（`127.0.0.1`）：`/list`、`/spawn-session`、`/stop-session`、`/stop`。
4. `ApiMachineClient` 长连服务端：心跳、机器元数据、RPC `spawn-happy-session`。
5. 手机点「新会话」→ 服务端转 RPC → daemon **detach spawn** 一个 `--happy-starting-mode remote` 子进程。
6. 心跳发现 `npm` 升级后的版本不一致会拉起新 daemon 并杀掉旧的。

注意：macOS `launchd` 会丢掉 Aqua/钥匙串上下文，Claude OAuth 静默 401。官方建议从交互式 shell 拉起 daemon，而不是 LaunchAgent。

**对本项目：** 远程起会话 = 「机器在线登记 + 本机 daemon spawn」，不是云端跑 Agent。daemon 必须继承用户的 PATH / 凭据。

## E2E 加密：密钥留设备，中继只传密文

见 `docs/encryption.md` + `happy-cli/src/api/encryption.ts`。

- 认证是密钥对，不是密码账号。私钥在 `access.key`。
- 会话元数据、消息、机器状态、artifact **离开设备前加密**。服务端 Postgres / S3 存 blob。
- 两套算法：旧 NaCl secretbox（XSalsa20-Poly1305）；新 AES-256-GCM dataKey（每会话/每机一把）。
- 配对：终端出 QR，手机扫码交换密钥，之后多端用同一会话密钥。
- 服务端职责：鉴权、会话索引、Socket.IO 转发、推送 token。**不能读内容。**

公共 relay 曾大面积超时（issue #295），所以有 `HAPPY_SERVER_URL` + `packages/happy-server-self-host`。中继是运维风险，不是安全边界。

**对本项目：** 遥控协议从第一天按「密文 + 设备密钥」设计。自建 relay 是必选项，不能绑死一家公共中继。

## 推送 + 权限批准

权限不是服务端策略，是 **本机 runner 把 `canUseTool` 挂起，等手机回包**。

Claude 路径（`permissionHandler.ts` + `claudeRemote.ts`）：

```
SDK canCallTool(tool, input, toolUseID)
  → PermissionHandler 建 pending Promise
  → 加密后发 permission 请求 + 推送
  → 手机批准/拒绝/改 mode/改 allowTools
  → resolve → SDK 继续或返回 error
```

模式：`default | acceptEdits | bypassPermissions | plan`（Happy 还映射 `yolo` / `safe-yolo` / `read-only`）。沙箱开着时强制 `bypassPermissions`（容器内再弹批准没意义）。

推送时机：要权限、出错、一轮跑完。`happy notify` 可手发。

不是所有 backend 都有批准面：agy `--print` 是 one-shot，选 `default` 也不会出现 Claude 那种逐工具弹窗。

**对本项目：** `#17` 权限门的远程腿 = 事件总线一条 `permission_request`，daemon 阻塞 `beforeToolCall`，客户端回 `permission_result`。模式与 Pi hook 对齐，不要做成「服务端替你批准」。

## 断线 / 恢复 / 设备切换

- 本机按任意键切回本地；手机接管走 remote mode（README：会 **restart session in remote mode**）。
- `setupOfflineReconnection`：服务端不可达时先用 offline stub，后台重连成功再 `onSessionSwap`。
- Socket：`session-alive` / `machine-alive`；状态更新乐观并发。
- `happy resume <id>` 对齐 Claude/Codex 会话文件；远程 SDK `--resume` 要带 UUID，光 `--resume` 不够。
- 会话 fork / 休眠 / 多设备时钟仍是坑。官方自己都在写 session-protocol v2。

**对本项目：** 断线重连、会话 fork-resume、多端时钟是建设手册点名的低估项。阶段 3 先做「单机在线 + 单遥控器」，不要一上来做多机多端无缝。

## 会话协议 vs ACP

Happy **自研**一套加密聊天事件（`docs/session-protocol.md`）：扁的 `ev.t` 流（`text` / `tool-call-start|end` / `turn-start|end`）。明确说 **不能直接当 ACP 用**：ACP 是明文 REST 的 agent 互操作；Happy 要加密、要渲染工具/权限/缩略图。

同时 CLI 又能 `happy acp <cmd>` 当 **Agent 后端**（`src/agent/acp/`）。两层不要混：

- ACP = 怎么驱动一个 Agent 进程
- Happy session protocol = 怎么把该进程的事件加密投到手机

## Happier 对照

Happier 是贡献者分叉：多客户端、多 Agent、默认把自托管当一等。架构同族（wrapper + relay + E2E）。本项目若做遥控，优先抄 Happy 的分层，自托管策略看 Happier 的部署经验。

## 对本项目：学什么、别抄什么

**学（必做）**

1. 控制面与执行面分离：执行永远本机。
2. 结构化 hook，禁止 PTY 当主路径。
3. daemon = 机器在线 + spawn；不是第二个 Agent。
4. E2E + 可替换 relay。
5. 权限 = 本机挂起 + 远端按钮 + 推送。

**别抄**

- 不要 fork Happy 当工作台（它没有工作区/Skills/MCP 产品层）。
- 不要把公共 Happy 服务器当依赖。
- 不要用 Happy 会话协议冒充 ACP；`#8` 另评 ACP 是否做一等 Agent 适配。
- 包 Claude/Codex 就要接受跟官方 CLI 版本；这是选「包第三方」路线的税。

## 建设手册订正

手册「包现有 CLI + daemon + E2E + 权限批准」正确。补三句：

1. Wrapper 的正确形态是 **SDK / stream-json / ACP**，PTY 已被他们自己放弃。
2. 远程模式会 **重启会话**，不是无损把同一 TTY 镜像到手机。
3. 权限流依赖各 Agent 是否暴露 `canUseTool`；没有该回调的 backend（如 agy print）做不到逐工具批准。
