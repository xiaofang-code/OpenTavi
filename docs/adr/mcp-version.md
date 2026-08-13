# ADR: 锁定 MCP 规范版本 2026-07-28

- 状态：已采纳
- 日期：2026-08-13
- 依据：https://modelcontextprotocol.io/specification/2026-07-28
- 变更说明：https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/specification/2026-07-28/changelog.mdx

## 决定

1. **新代码只实现 MCP `2026-07-28`。** 不按 2025-11-25 及更早版本设计 client / server。
2. **宿主语言用 TypeScript**，官方 SDK：`@modelcontextprotocol/*` **v2**（Node / Bun / Deno）。这是 Tier 1 实现，与 Pi / 工作台同语言。
3. **Client 必须同时支持 `stdio` 与 Streamable HTTP。** 禁止依赖 `Mcp-Session-Id` 或 `initialize` 握手。
4. 旧 HTTP+SSE、Roots / Sampling / Logging、DCR 不当一等能力。兼容窗口见下文。

## 为什么锁这一版

`2026-07-28` 是上线以来最大一次破发修订（2026-07-28 正式发布）。按旧版实现的 client 在升级时会直接不可用。核心变化：

| 项 | 旧（至 2025-11-25） | 2026-07-28 |
|----|---------------------|------------|
| 会话 | `initialize` / `initialized` + `Mcp-Session-Id` | **无协议级会话**。每请求在 `_meta` 自带 `protocolVersion` / `clientInfo` / `clientCapabilities` |
| 能力探测 | 握手 | **`server/discover`（server MUST）**，client MAY 先调 |
| Server→Client 请求 | elicitation / sampling / roots 由 server 反向发起 | **MRTR**：返回 `resultType: "input_required"`，client 带 `inputResponses` 重试原方法 |
| HTTP 路由 | 只能看 body | 强制头 **`Mcp-Method` / `Mcp-Name`** |
| list 缓存 | 无标准字段 | 结果必须带 **`ttlMs` / `cacheScope`** |
| 订阅 | GET SSE + `resources/subscribe` | **`subscriptions/listen`**（单条长 POST） |
| Tasks | 核心实验特性 | 扩展 `io.modelcontextprotocol/tasks` |
| Auth | OAuth 2.1 + DCR (RFC 7591) | **RFC 9207 `iss` 校验**；DCR 废弃，转向 **CIMD** |
| 传输 | HTTP+SSE 已软废弃 | HTTP+SSE **正式 Deprecated**，只留 stdio + Streamable HTTP |

版本不匹配返回 `UnsupportedProtocolVersionError`（`-32022`）。

## SDK 成熟度（2026-08-13）

官方分层：

| 档 | 语言 | 对 2026-07-28 |
|----|------|----------------|
| Tier 1 | TypeScript v2、Python `mcp` v2、Go、C# v2.0 | 发布日即可说该版本。TS/Python client 默认可 `server/discover`，旧 server 回退 `initialize`。v2 **server** 可同时答 `discover` 与旧握手 |
| Tier 2 | Java、Ruby、Rust | Rust 仍 beta。宿主不选这些 |

本仓库：

- **Host / client**：TypeScript v2 SDK。
- **最小示例 server（#11）**：同一 TS SDK，stdio + 可选 Streamable HTTP。
- 不引入 Python/Go 第二套 runtime，除非以后单独做非 TS 扩展。

## Client 传输与会话策略

规范：stdio = 本机子进程换行 JSON-RPC；Streamable HTTP = 每条消息一次 POST，应答为 JSON 或**该请求范围内的** SSE。协议语义与传输无关。

本项目 client **必须**：

1. 连本地项目 MCP 走 **stdio**（用户配 `command` + `args`）。
2. 连远程 MCP 走 **Streamable HTTP**（单 endpoint POST）。发 `MCP-Protocol-Version: 2026-07-28`、`Mcp-Method`、`Mcp-Name`；`Accept: application/json, text/event-stream`。
3. **不读、不存、不发 `Mcp-Session-Id`。** 跨调用状态只能是 server 作为普通工具参数发回来的 handle。
4. 每请求带齐 `_meta`。可选先 `server/discover`。
5. 实现 **MRTR**：见到 `resultType: "input_required"` 就采集输入并重试；缺字段的旧结果当 `"complete"`。
6. 断流后 **用新 request id 重发**，不依赖 `Last-Event-ID`（已删除）。
7. 遵守 list 的 `ttlMs` / `cacheScope`，减少空转 list。

本项目 client **禁止**：

- 实现旧 HTTP+SSE 作为主路径。
- 在新代码里实现 Roots / Sampling / Logging（Deprecated，至少 12 个月后移除）。工作区根目录走工作台配置，不走 `roots/list`。
- 默认打开 Tasks 扩展。需要长任务再单独评估 `io.modelcontextprotocol/tasks`。
- 把 DCR 当默认注册；优先 CIMD。只对不支持 CIMD 的旧授权服务器回退 DCR。

## 兼容策略

| 对端 | 策略 |
|------|------|
| 新 server（2026-07-28） | 原生：discover / 每请求 `_meta` / MRTR / 无 session |
| 旧 server（≤2025-11-25） | 仅通过 **官方 TS v2 client 的回退**（discover 失败再 `initialize`）。不自研第二套协议栈。发现仅支持 HTTP+SSE 的 server → 标不兼容，引导对方升级 |
| 我们自己的 server | 只发 2026-07-28。可用 SDK 顺带答旧 `initialize`，但测试与文档以无会话路径为准 |
| 第三方过期 MCP | 工作台配置里标「协议过旧」，不静默降级到已删除的传输 |

## 对后续卡

- **#11** 最小 MCP server：必须是 2026-07-28，stdio 可跑通；HTTP 带 `Mcp-Method`/`Mcp-Name`；无 session id。
- **#14 / #16**：MCP 适配器是工作台扩展点，不是 Pi 核心（Pi 官方「No MCP」）。工具调用仍进 Pi，MCP 只是 ToolDefinition 来源。
- **#17**：MCP 的 elicitation 走 MRTR，与权限门不同。权限门拦的是 Pi `beforeToolCall`；不要把两者揉成一个状态机。

## 推翻条件

出现以下信号才重开此 ADR：

- 官方在 12 个月内再发破发修订且 TS v2 跟不上；
- 生态主流 server 长期停在 2025-11-25，导致本 client 连不上常用工具；
- 官方废弃 TypeScript 作为 Tier 1。

未出现上述信号时，禁止另起「先兼容旧版再升级」的平行实现。
