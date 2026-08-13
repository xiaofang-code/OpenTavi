# 阶段 3 推送（完成 / 卡住 / 要决策）

**实现真相源：** `packages/push`（`@opentavi/push`）。本文只保留设计说明。

依据：ADR-001 C、`docs/architecture-notes.md` §4、`docs/notes/happy.md`、`docs/notes/remote-control-comparison.md`。  
本卡只定 **何时叫醒遥控器、叫醒时带什么**。Daemon（#24）订阅总线后调用本模块；PWA（#27）拉收件箱或挂 Web Push。不在这里实现 Service Worker、VAPID 申请或中继 HTTP。

## 决定

**默认传输：按设备的轮询收件箱。Web Push 是可选第二通道，同一份 wake-up 信封。**

| 选项 | 结论 |
|---|---|
| 只做 Web Push | 放弃作默认。要 HTTPS、VAPID、浏览器授权、Service Worker；桌面另一浏览器 / 开发机经常没有。 |
| 只做轮询 | 能闭环，但锁屏后不醒。当默认即可验收「要决策 / 报错 / 跑完」。 |
| 收件箱 + 可选 Web Push | **采纳。** 收件箱永远写；设备登记了 Web Push 订阅再多送一封。 |

推送是 **叫醒**，不是内容通道。工具参数、路径、密钥、模型原文走 Bridge 密文（#26）。中继 / 浏览器推送服务不可读会话。

## 不做什么

- 不订阅事件总线（#16 的合同；本模块只消费已经归一化的事件）。
- 不阻塞 `beforeToolCall`（那是 #17）。推送失败不得耽误权限挂起。
- 不在本卡创建 `packages/`（等 #15）。落点：`packages/daemon` 调 planner，`packages/remote-pwa` 轮询 / 挂 SW。
- 不做 FCM / APNs 原生通道、不做多设备时钟、不把 `message.delta` 当推送。

## 触发（只这三类）

| 总线事件 | 类别 | 用户看见 |
|---|---|---|
| `permission.requested` | `decision` | 要决策 |
| `error` | `error` | 卡住 / 报错 |
| `session.ended` | `completed` | 跑完了 |

其它事件（`message.*`、`tool.*`、`permission.resolved`、`session.started`）**一律不推**。同一 `eventId` 只派一次。

## Wake-up 信封

```json
{
  "v": 1,
  "kind": "opentavi.push",
  "category": "decision",
  "sessionId": "<id>",
  "eventId": 42,
  "title": "OpenTavi needs a decision",
  "body": "A session is waiting for permission.",
  "deepLink": "opentavi://session/<id>?focus=permission"
}
```

| 字段 | 规则 |
|---|---|
| `title` / `body` | 固定套话，按 `category` 选择。禁止拼工具名、路径、报错栈、模型原文。 |
| `deepLink` | 只含 `sessionId` + focus 提示。`decision` → `focus=permission`，其余 → `focus=session`。 |
| `eventId` | 总线单调 id，供去重与续订对齐。 |

实现必须从输入事件 **只读** `type` / `eventId` / `sessionId`。`payload` 即使带了密钥也不得进入信封。

## 收件箱（默认传输）

按 `deviceId` 分行。Daemon 以后可落 `~/.opentavi/push-inbox.jsonl`；本卡内存即可。

```
enqueue(deviceId, envelope) → item { id, deviceId, createdAt, envelope, acked }
poll(deviceId, sinceId)     → { items, nextId }   // 未 ack、id > sinceId
ack(deviceId, ids)
```

- `id` 单调，从 1 起。
- 已 ack 的不再返回。
- 只投递给调用方给出的设备列表（应对齐 `paired-devices.json` 里未撤销的设备；本卡不读盘）。

PWA 在前台也可轮询；自己在看的会话可以丢弃同类通知，那是 UI 的事。

## Web Push（可选）

设备绑定里可挂一份浏览器订阅：`{ endpoint, p256dh, auth }`。  
本卡只产出与收件箱相同的 JSON 信封，并声明「有订阅则 fan-out」。真正的 VAPID 签名与 `web-push` 发送留给 Daemon。

约束：

- 未配置 VAPID / 无订阅 → 静默跳过，不影响收件箱。
- payload ≤ 2KiB（本信封远小于此）。
- 不把订阅 endpoint 写入事件总线或 git。

## 与邻卡

- #16 总线：出站 `permission.requested` / `error` / `session.ended` 必须带 `eventId` + `sessionId`。总线自己不推送。
- #17 权限门：推送失败不能自动批准或拒绝。
- #24 Daemon：唯一调用 `observe` + fan-out 的进程；可跳过「当前 Bridge 已在线」的 Web Push，但收件箱仍写。
- #26 Bridge：内容通道。推送不得代替 Bridge。
- #27 PWA：`GET` 收件箱 + 可选挂 SW。点通知走 `deepLink`。
- #25 配对：只推给未撤销设备。

## 测试向量（实现必须覆盖）

1. 三类触发事件各产出对应 `category`，文案不含 payload 内容。
2. `message.delta` / `tool.started` / `permission.resolved` → 无信封。
3. 同一 `eventId` 第二次 → 丢弃。
4. 事件 `payload` 含假密钥 / 路径 → 信封 JSON 里不出现这些字符串。
5. 收件箱：poll 按 `sinceId` 增量；ack 后不再出现；设备之间隔离。
6. 有 Web Push 订阅的设备：fan-out 标记为 `inbox` + `web-push`；无订阅只有 `inbox`。
