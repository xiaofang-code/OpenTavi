# Bridge：密文收发

**实现真相源：** `packages/bridge`（`@opentavi/bridge`）。本文只保留设计说明。

依据：ADR-001 C、ADR-002 远程模块、`docs/design/pairing.md`、`docs/design/push.md`。  
本卡定 **本机 EventBus ↔ 遥控器** 的信封。中继只转发密文。第一期可用 TLS 当传输；完整 E2E（X25519 + 每会话 dataKey）后置，接口不变。

## 目标

- **出站**：订阅 EventBus 的 durable 事件，封成信封再交给 Daemon / Relay。
- **入站**：拆信封后只允许注入 `message.user` 与 `permission.granted` / `permission.denied`（卡面 `permission.resolved` 的两个终态）。
- 中继 **不能** 读 `payload`。路由字段（`sessionId` / `seq` / `kid`）可明文，便于按会话转发和按 `seq` 续订。
- 推送（#28）只叫醒；内容走本桥。

## 不做什么

- 不实现 WebSocket / Socket.IO / 中继服务。
- 不配对（#25）、不 Daemon 常驻（#24）、不 PWA UI（#27）。
- 不订阅 `message.delta`（不 durable）。
- 不在本卡新建 `packages/`。落点：`packages/daemon` 调本信封；以后可迁 `@opentavi/bridge`。

## 信封

```json
{
  "v": 1,
  "kind": "opentavi.bridge",
  "sessionId": "<uuid>",
  "seq": 12,
  "kid": "<key-id>",
  "iv": "<base64url 12B>",
  "tag": "<base64url 16B>",
  "enc": "<base64url AES-256-GCM(ciphertext of BusEvent)>"
}
```

- 算法：AES-256-GCM。`kid` 指向本机与已绑定设备共享的会话密钥（配对完成后 HKDF；测试可用 raw 32B）。
- 明文 AAD = `v | kind | sessionId | seq | kid`，防改路由字段。
- 整份 `BusEvent`（含 `payload`）进 `enc`。`message.delta` 不得封、不得入站。

## 出站

```
bus.subscribe(sessionId, lastAckedSeq, event => {
  if (!isDurable(event.type)) return
  send(seal(key, event))
})
```

断线后续订：遥控器报 `lastSeq`，本机 `subscribe(sessionId, lastSeq)` 重放 JSONL（#20）后再跟 live。

## 入站（白名单）

| 遥控器意图 | 注入总线 |
|---|---|
| `{ intent: "message.user", text }` | `publish({ type:"message.user", source:"user", payload:{ text } })` |
| `{ intent: "permission.resolved", decision:"allow"\|"deny", requestId, causeSeq? }` | `permission.granted` 或 `permission.denied` |

其它 `type` / `intent` → 丢弃。不得经 Bridge 注入 `tool.*` 或伪造 `session.started`。

## 密钥

配对（#25）交换长期 pk 后派生 `sessionKey`。`revokedAt` 非空的设备：拒绝 `seal`/`open`。密钥不进 EventBus、不进 JSONL 明文。

TLS 过渡：传输可先 TLS，信封仍封（中继即使是自建也当不可信）。

## 测试向量

1. seal → open 得到原事件；改 `sessionId` 或 `enc` → open 失败。
2. `message.delta` 拒绝封包。
3. 入站 `message.user` / `permission.resolved` 映射正确；其它 intent 拒绝。
4. 错误密钥无法解密。
