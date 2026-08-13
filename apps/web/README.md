# @opentavi/web

工作台 UI。最小 Vite 壳：选工作区、发消息到占位 Runtime、看 EventBus。

```bash
npm run dev -w @opentavi/web
```

不跑 Agent 循环。Pi 接入是 #21。

**依赖方向：** → session、workspace、event-bus、permission。不依赖 runtime / mcp-host / acp-client 的实现细节。
