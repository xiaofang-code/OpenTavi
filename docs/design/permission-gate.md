# 权限门（工具批准状态机）

依据：ADR-002 §9、`docs/notes/happy.md`、`docs/notes/remote-control-comparison.md`、官方 RC `dialogExpiry`。  
挂点：Pi `beforeToolCall`、ACP `session/request_permission`。**MCP elicitation（MRTR）不是本模块。**

本卡不抢 `packages/`（#15 已 stub `@opentavi/permission`）。实现：`docs/design/permission-gate.mjs`。合并 #15 后迁入该包。

## 合同（ADR-002，不改语义）

```
request(req) → Promise<'allow' | 'deny' | 'allow_session'>
resolve(id, decision)                         // 本机 UI 与远程同一入口
```

`request` 可挂起。调用方（Runtime / ACP）在 Promise 落地前不得执行工具。

## 状态机

```
              request()
                  │
                  ▼
             requested ──────── policy=always / 命中白名单 ──► granted
                  │
                  │ policy=never ─────────────────────────────► denied
                  │
                  │ policy=confirm_risky 且 risk=low ─────────► granted
                  │
                  │ 否则等待（本机或远程 resolve）
                  ├─ allow / allow_session ───────────────────► granted
                  ├─ deny ────────────────────────────────────► denied
                  └─ now >= expiresAt ────────────────────────► timed_out ≡ deny
```

| 态 | 总线事件 | Promise |
|---|---|---|
| requested | `permission.requested` | pending |
| granted | `permission.granted` | `allow` / `allow_session` |
| denied | `permission.denied` | `deny` |
| timed_out | `permission.timed_out` | `deny` |

超时默认 **5 分钟**（抄官方 `dialogExpiry`），默认动作 **拒绝**。没有「超时当同意」。  
同一 `id` 的第二次 `request` 复用同一 Promise（恢复会话时 Runtime 按悬挂请求重挂）。

进程重启：把未终态记录喂回 `restore(records)`。`expiresAt` 已过 → 立即 `timed_out`；否则重新计时等待 `resolve`。

## 策略（第一期只有这三个名字）

| policy | 行为 |
|---|---|
| `always` | 自动批准，**仍发事件**（审计）。这是显式策略，不是 CLI 隐藏旗标。 |
| `never` | 自动拒绝。 |
| `confirm_risky` | **默认。** `low` 自动过；`medium` / `high` 等人。 |

禁止 `--dangerously-skip-permissions` 这类旁路。要省事就设 `always`，且必须可在设置里看见。

## 危险分级（枚举时不得漏 MCP）

官方 RC #60385：MCP 写工具在 web UI 不出现。我们的规则是 **MCP 默认按写工具，除非名字明显只读**。

| risk | 例子 | confirm_risky |
|---|---|---|
| `low` | `read`、`mcp:*` 且名为 get/list/read/search/find | 自动 allow |
| `medium` | 未识别的非 MCP 工具 | 等人 |
| `high` | `write` / `edit` / `bash`；网络；**其余全部 MCP** | 等人 |

`risk` 必须出现在 `permission.requested` 的 payload 里，供 UI 把高危画成与 `read` 不同的确认框。用户默认乱点批准——文案和颜色必须按 risk 分档，否则门等于没有。

## 粒度

`allow` = 这一次。  
`allow_session` = 本 `sessionId` + 同 `toolName`（及可选 path 前缀）本会话不再问。  
永久白名单：`remember({ toolName, pathPrefix?, scope:'permanent' })`，跨会话。按路径前缀匹配 `args.path` / `args.file` / `args.command` 不做模糊子串（防 `bash` 白名单误伤）。

没有「按这次参数永久允许但参数来自模型」的隐式扩大。

## 批准来源

`resolve` 不区分本机 / 远程。远程只是把 `permission.granted|denied` 注入总线的另一头（#16）。Gate 自己不认设备。

推送（#28）看 `permission.requested` 即可。推送失败不得 `resolve`。

## 不做

- 不执行工具、不读工作区。
- 不处理 MRTR / elicitation。
- 不做服务端代批。
- 不把 ChatPath 接进来（ADR-002 推翻条件）。

## 测试向量

1. `confirm_risky`：`read` 自动 allow；`write` / `bash` / 匿名 MCP 工具挂起。
2. `mcp:fs/read` 为 low；`mcp:github/create_issue` 为 high（#60385）。
3. `resolve(allow_session)` 后同会话同工具不再挂起；其它会话仍问。
4. 超时 → `deny` + `permission.timed_out`。
5. `restore` 过期记录立刻 timeout；未过期可继续 `resolve`。
6. `always` 仍发布 `permission.granted`；无 skip 旗标。
