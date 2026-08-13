# MCP 2026-07-28 最小 server 踩坑

验证日：2026-08-13。SDK：`@modelcontextprotocol/server|client|node@2.0.0`，`zod@4.4`。协议钉死 `2026-07-28`。`npm run smoke` 双传输全绿。

## 结论（给后续）

- **TS v2 对 2026-07-28 已可用**，不必自研 JSON-RPC。server / client 拆包，HTTP 用 `@modelcontextprotocol/node` 的 `toNodeHandler`。
- 默认 `Client` 仍走 **legacy `initialize`**。要测无会话路径必须 `versionNegotiation: { mode: { pin: '2026-07-28' } }`（或 `'auto'`）。Host 代码禁止用默认 mode。
- 现代连接上 `ctx.mcpReq.elicitInput` **会抛**。handler 必须 `return inputRequired(...)`，用 `acceptedContent(ctx.mcpReq.inputResponses, key, schema)` 读重试答案。
- Streamable HTTP **强制** `Mcp-Method`；`tools/call` / `resources/read` 还要 `Mcp-Name`。`Mcp-Session-Id` 请求响应都没有。
- `ttlMs` / `cacheScope` 在 **list 结果根上**（discover 实测 `ttlMs: 0`, `cacheScope: "private"`），不在每个 tool 对象上。

## 接口形状（实测）

`tools/call confirm-echo` 第一次：

```json
{ "resultType": "input_required", "inputRequests": {
    "confirm": { "method": "elicitation/create", "params": {
      "mode": "form", "message": "Echo \"raw-mrtr\"?",
      "requestedSchema": { "type": "object", "properties": { "confirm": { "type": "boolean" } }, "required": ["confirm"] }
    }}
}}
```

同一 URL 再 POST，body 多：

```json
"inputResponses": { "confirm": { "action": "accept", "content": { "confirm": true } } }
```

得到 `{ "resultType": "complete", "content": [{ "type": "text", "text": "confirmed-echo: …" }] }`。无 session，无 Last-Event-ID。

`server/discover` 回 `supportedVersions: ["2026-07-28"]` + capabilities + `resultType: "complete"`。每请求 `_meta` 里带 `protocolVersion` / `clientInfo` / `clientCapabilities`。

SDK client 若声明 `capabilities.elicitation.form` 并 `setRequestHandler('elicitation/create')`，`callTool` 会自己走完 MRTR。原始 HTTP 必须自己重试。

## 踩坑

1. **stdout 是协议通道**（stdio）。任何 `console.log` 都会毁掉 JSON-RPC。日志只用 `console.error`。
2. **`type: "module"` + Zod v4**：`import * as z from 'zod/v4'`。v3 的 `z.object` 不能直接当 `inputSchema`。
3. **工厂必须无状态**：`createMcpHandler(factory)` 每个 HTTP 请求 new 一个 `McpServer`。跨请求状态只能放 `requestState`（HMAC 签名，客户端可见 payload，别塞密钥）。
4. **elicitation schema 极窄**：只能扁平 primitive。嵌套 object / `.regex()` / exclusive bound 在构建 `inputRequired.elicit` 时 `TypeError`。
5. **Host header 校验**：裸 `node:http` 必须自己套 `localhostHostValidation` + `localhostOriginValidation`，否则 DNS rebinding。Express/Hono/Fastify 工厂默认开。
6. **stdio + `mode: 'auto'`** 会多 spawn 一个 sibling 做 `server/discover` probe。CLI 一次性工具别默认 auto。本 spike 用 pin。
7. **`responseMode: 'json'`** 丢掉中途 notification；`subscriptions/listen` 仍走 SSE。本 spike 无订阅，json 够用。
8. 官方 first-client 教程仍写「`connect()` 做 initialize handshake」——那是 **默认 legacy**。新代码不要照抄。

## SDK 成熟度

v2.0.0 对 discover / 无 session / 双传输 / MRTR / 强制头都通。未测：CIMD、RFC 9207、`subscriptions/listen`、Tasks 扩展。#14 适配器只依赖本 spike 已验证的子集即可。
