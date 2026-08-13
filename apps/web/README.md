# @opentavi/web

工作台 UI + 本机 host。

浏览器不能直接 import Node / Pi。`src/host.ts` 在 Vite 进程里接上 Workspace、JSONL Session、RuntimeAdapter、PermissionGate；页面只打 `/api`。

选真实工作区、复用已持久化的会话。发送会走 demo Pi factory（`bash`）并按 `confirm_risky` 挂起批准。

```bash
npm run dev -w @opentavi/web
# 或仓库根目录
npm run dev:web
```

数据目录默认 `~/.opentavi`，可用 `OPENTAVI_HOME` 覆盖。
