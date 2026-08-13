# Spike: MCP 2026-07-28 最小 server

验证 ADR `docs/adr/mcp-version.md`：TypeScript v2 SDK、无会话、stdio + Streamable HTTP、MRTR。

```bash
cd spikes/minimal-mcp-server
npm install
npm run smoke
```

- `npm run start:stdio` — 本机子进程
- `npm run start:http` — `http://127.0.0.1:8765/mcp`

踩坑见 [NOTES.md](./NOTES.md)。
