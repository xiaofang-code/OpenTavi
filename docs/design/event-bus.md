# 会话事件总线（进程内）

依据：ADR-002 §8、`docs/notes/openhands.md` §6、`docs/architecture-notes.md` §4。  
本期只定 **契约 + 内存实现**。不绑 WS / IPC / Bridge。Daemon（#24）以后直接订阅同一接口。

## 落点

#15 会建 `@opentavi/event-bus`。本卡不抢 `packages/`（#15 已在 stub 类型）。实现先放：

- `docs/design/event-bus.mjs`
- `docs/design/event-bus.test.mjs`

#15 合并后把 `createEventBus` 原样迁入 `packages/event-bus`。类型名以 ADR-002 为准，不另起一套。

## 合同（与 ADR-002 一致）

```
publish(input) → BusEvent
subscribe(sessionId, fromSeq, cb) → unsubscribe
get(sessionId, seq) → BusEvent | undefined
```

| 字段 | 含义 |
|---|---|
| `seq` | **每会话**单调，从 1 起。订阅 cursor。与将来 JSONL 同一套。 |
| `id` | 稳定 uuid。可在 `publish` 时自带（幂等重放），否则生成。 |
| `ts` | ISO-8601。 |
| `sessionId` / `type` / `source` / `causeSeq?` / `payload` | 见 ADR。 |

`fromSeq` 表示「该 seq **之后**」：`subscribe(id, 2)` 先重放 `seq>=3` 再跟 live。

## 事件

沿用 ADR 枚举，不扩类型。任务卡里的「创建 / 恢复 / fork」收成 `session.started.payload.reason`：

| type | durable | 说明 |
|---|---|---|
| `session.started` | 是 | `payload.reason = create \| resume \| fork`；fork 带 `parentId` |
| `session.ended` | 是 | |
| `message.user` / `message.agent` | 是 | 注入用户消息走 `publish({ type:'message.user', source:'user' })` |
| `message.delta` | **否** | 只 live；`get` / 重连不补。`seq` 贴在当前最后一条 durable 上，不占号 |
| `tool.started` / `tool.updated` / `tool.completed` / `tool.failed` | 是 | 结果用 `causeSeq` 回指 started |
| `permission.requested` / `granted` / `denied` / `timed_out` | 是 | 显式事件（不学 OpenHands 的「二次 run = 批准」） |
| `session.cancel` / `error` | 是 | 注入取消同样 `publish` |

唯一写入口是 `publish`。UI 与远程不得直调 Runtime。

## 密钥与信封

落盘 / 广播前对 `payload` 做键名脱敏：`token` / `apiKey` / `password` / `secret` / `authorization` / `privateKey` / `accessKey` → `"<secret_hidden>"`。

已封好的信封原样放过，不拆 `enc`：

```json
{ "enc": "<ciphertext>", "kid": "<key-id>" }
```

本机进程内不加密（ADR-002）。离开本机由 #26 Bridge 封。

## 不做

- 不写 JSONL（#20）。
- 不推送（#28 订阅 durable 事件即可）。
- 不维护第二份 pending 队列（权限挂起看「有 requested、无终态」）。
- 不引入 OpenHands / Socket.IO 类型。

## 测试向量

1. `publish` 分配 `seq/id/ts`；`get` 能取回。
2. `subscribe(fromSeq)` 先 replay 再 live；退订后不再收。
3. `message.delta` live 可见，不进 `get`、不进重放。
4. 注入 `message.user` / `permission.granted` 与本地事件同一条路径。
5. payload 里的 `apiKey` 被替换；`{enc,kid}` 信封保持原样。
6. 会话之间 `seq` 独立。
