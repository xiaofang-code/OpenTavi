# 阶段 3 验收记录（#39）

日期：2026-08-13  
执行：grok-dev-2  
环境：Windows，无 Git remote，无第二台设备和第二浏览器 profile 的人工操作。

结论：**阶段 3 产品闭环未实测通过。** 模块在 package 层可单测，但 Daemon → Bridge → PWA 没有串成两个独立客户端。

## 手册四条

| 标准 | 结果 | 证据 |
|---|---|---|
| 另一浏览器看到本机会话并双向发消息 | **FAIL** | `apps/pwa` 用 `createInProcessPort`，进程内自说自话。没有 HTTP/WS 接到 `packages/daemon`。无法开第二个 profile 连同一会话。 |
| 远程批准 / 拒绝（含拒绝） | **FAIL（产品） / PASS（注入合同）** | PWA `createRemoteController.resolve('deny'\|'allow')` 单测通过，发的是 EventBus `permission.granted/denied`。没有远程设备上的真实按钮路径。 |
| 断线后按 `fromSeq` 续订，不丢、不重放已消费 | **PASS（总线） / FAIL（遥控链路）** | `packages/event-bus`：`subscribe(id, fromSeq)` 只重放 `seq > fromSeq`。没有 Daemon 掉线再连的集成测。 |
| 明文不经不可信中继 | **PASS（信封） / 未接 relay** | `packages/bridge`：`seal` 后 JSON 不含 payload 明文；篡改 sessionId/enc 会 `open` 失败。没有真实中继进程。 |

## 调研附加坑

| 项 | 结果 |
|---|---|
| 笔记本休眠唤醒 | **未测**（无设备实验） |
| vs 官方 RC 约 10 分钟断网超时 | **我们没有会话级断网超时。** 权限门默认 5 分钟 `dialogExpiry` 后 **拒绝**（`DEFAULT_TIMEOUT_MS`）。EventBus / Daemon 不会因 10 分钟无包杀掉会话。这是有意的（调研批评官方 RC）。 |
| 远程 UI 必现权限（避 #60385） | **合同在，UI 未接。** `classifyTool('mcp:…/create*')` → high；`permission.requested` 带 `risk`。PWA 高危用 `.danger` 样式。远程真机未点过。 |

## 已具备、尚未接线

- `@opentavi/daemon`：本机 127.0.0.1 单实例锁 + 会话登记
- `@opentavi/pairing`：一次性 token
- `@opentavi/bridge`：AES-256-GCM 信封
- `@opentavi/push`：收件箱 fan-out
- `@opentavi/pwa`：列表 / 聊天 / 批准（仅进程内 port）

缺口：PWA `RemotePort` 的 Bridge 适配器；Daemon 把 EventBus 封进 Bridge；配对后的会话密钥交给两端。

## 新卡

见看板 **#42**（接通 Daemon–Bridge–PWA）。休眠/真机留给有设备后再开。
