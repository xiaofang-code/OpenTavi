# Spike: MCP 2026-07-28 最小 server

验证 ADR `docs/adr/mcp-version.md`：TypeScript v2 SDK、无会话、stdio + Streamable HTTP、MRTR。

独立于根 workspace（spike 钉 TS 7 / MCP SDK v2，不污染主仓 lock）。

干净 clone 复现：

```bash
cd spikes/minimal-mcp-server
npm ci
npm run smoke
```

开发机首次生成 lock 才用 `npm install`。lock 必须入库，否则 `npm ci` 会拒绝。

- `npm run start:stdio` — 本机子进程
- `npm run start:http` — `http://127.0.0.1:8765/mcp`

踩坑见 [NOTES.md](./NOTES.md)。
