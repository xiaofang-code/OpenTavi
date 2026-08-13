# 设备配对（QR / 一次性 token）

**实现真相源：** `packages/pairing`（`@opentavi/pairing`）。本文只保留设计说明。

依据：ADR-001 C、Happy 配对模型、`docs/notes/happy.md`。  
本卡只定 **身份与绑定**。Daemon（#24）、Bridge（#26）、PWA（#27）消费本协议，不在这里实现网络或 UI。

## 目标

- 手机 / 另一浏览器成为本机 Daemon 的受信设备。
- **长期密钥只存在设备上**，中继永远看不到私钥。
- 配对用 **一次性 token + QR**，短 TTL，用过即废。
- 阶段 3 第一期：一台本机 + 一台遥控器。不做多机时钟。

## 不做什么

- 不实现完整 E2E 中继（允许以后 Bridge 先走 TLS）。
- 不在中继上建账号密码。
- 不把配对做成 OAuth「登录云」。
- 不在本卡创建 `packages/`（等 #15）。实现落点：`packages/daemon` 发 token，`packages/remote-bridge` 验绑定。

## 角色

| 角色 | 持有 |
|---|---|
| Machine | 本机长期 `machine_id` + Ed25519 `machine_sk/pk` |
| Device | 遥控器长期 `device_id` + Ed25519 `device_sk/pk` |
| Pairing token | 本机签发的一次性秘密，只经 QR / 本机展示，不经中继明文长期存放 |

## Token

```
token = base64url( 32 random bytes )
ttl   = 120s（可配，上限 10min）
uses  = 1
```

本机只存 `token_id`（UUID）+ `sha256(token)` + `expires_at` + `state`。  
**明文 token 只在生成时进入 QR。** 磁盘上不留明文。

状态：`issued → consumed | expired | revoked`。

## QR payload（UTF-8 JSON，版本化）

```json
{
  "v": 1,
  "kind": "opentavi.pair",
  "token": "<base64url>",
  "tokenId": "<uuid>",
  "machineId": "<uuid>",
  "machinePk": "<base64url ed25519>",
  "issuedAt": 1780000000,
  "expiresAt": 1780000120,
  "relayHint": "https://relay.example or wss://…",
  "daemonHint": "http://127.0.0.1:port  (optional, same-LAN only)"
}
```

- `relayHint` 可空：仅局域网 `daemonHint` 配对（开发用）。
- QR 容量：上述字段远小于 Version 10 上限。
- 扫描端必须校验 `kind`、`v`、`expiresAt`。

## 握手（本机已在线）

```
1. Daemon: 生成 token，本地记下 hash，展示 QR
2. Device: 扫码；自己生成 device_id / device_sk（若尚未有）
3. Device → Machine（经 daemonHint 或 relay 密文信封）:
     pair.request {
       tokenId, token,
       deviceId, devicePk,
       deviceName, signed: sign(device_sk, tokenId || machineId || deviceId)
     }
4. Machine:
     - hash(token) 匹配且 state=issued 且 now < expiresAt
     - 验签
     - 记绑定 { deviceId, devicePk, name, boundAt }
     - token → consumed
     - 回 pair.ok { machineId, machinePk, boundAt }
5. Device 持久化 { machineId, machinePk }，之后会话密钥用双方静态键做 X25519/HKDF
   （具体会话加密在 #26；本卡只要求双方已交换长期 pk）
```

失败：token 错 / 过期 / 已用 → `pair.reject`，不泄露是哪一种以上的细节给中继日志。本机 UI 可区分。

## 绑定记录（本机）

`~/.opentavi/paired-devices.json`（路径随 #15 最终配置根）：

```json
{
  "version": 1,
  "machineId": "…",
  "devices": [
    {
      "deviceId": "…",
      "devicePk": "…",
      "name": "Pixel",
      "boundAt": 1780000121,
      "revokedAt": null
    }
  ]
}
```

撤销：`revokedAt` 非空，Bridge 拒绝该 `deviceId`。不删公钥，便于审计。

遥控器存 `~` 或浏览器不可导出存储：`device_sk`、已绑定 `machineId/pk`。Web 第一期用不可导出 CryptoKey；清站即需重新配对。

## 密钥纪律

| 材料 | 在哪 | 禁止 |
|---|---|---|
| `machine_sk` / `device_sk` | 只在各自设备 | 上传、进 Git、进事件总线明文、进中继 |
| token 明文 | 内存 + QR，≤TTL | 写盘、写 activity 日志 |
| 长期 pk / id | 可进绑定文件与 QR | 当认证秘密 |

事件总线（#16）若要发「配对成功」，只带 `deviceId` + `name`，不带 token、不带 sk。

## 测试向量（实现时必须覆盖）

1. 未过期 token + 正确签名 → 绑定成功，二次使用同一 token → reject。
2. 过期 token → reject，不写绑定。
3. 签名 `deviceId` 与 payload 不一致 → reject。
4. `revokedAt` 已设的设备再连 → Bridge 拒绝（#26 验收，本卡记录合同）。
5. QR JSON 缺 `kind` 或 `v !== 1` → 扫描端拒绝。

## 与邻卡

- #24 Daemon：唯一允许 `pair.issue` / `pair.accept` 的进程。
- #26 Bridge：只认 `paired-devices.json` 里未撤销的 `devicePk`。
- #27 PWA：扫 QR + 调 `pair.request`。
- #16：配对不是会话事件；最多一条 `device.paired` 通知。
